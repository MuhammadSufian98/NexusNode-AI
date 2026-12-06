import groq from "../utils/groq.js";
import { createResilientGroqCompletion } from "../utils/resilientGroq.js";
import { getLocalEmbeddingsBatch } from "../utils/localEmbedding.js";
import { hybridSearch, retrieveRelevantChunks } from "./hybridSearch.js";

const MAX_TEXT_LENGTH = 4000;
const MAX_CLAIMS = 12;
const TOP_CHUNKS_PER_CLAIM = 3;
const GROUNDING_THRESHOLD = 0.28;
const ALLOWED_VERDICTS = new Set(["VERIFIED", "PARTIAL", "CONTRADICTED", "UNVERIFIED"]);

const AUDITOR_MODEL =
  process.env.GROQ_AUDITOR_MODEL ||
  process.env.GROQ_SUGGESTIONS_MODEL ||
  "openai/gpt-oss-20b";

/**
 * Strips markdown code fences and attempts to parse JSON from an LLM response.
 * Falls back to balanced-brace extraction and key-level recovery if truncated.
 */
function parseJsonSafely(rawContent) {
  if (!rawContent || typeof rawContent !== "string") return null;
  const cleaned = rawContent
    .trim()
    .replace(/```(?:json)?\s*/gi, "")
    .replace(/```/g, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Extract first balanced {...} object
    const startIdx = cleaned.indexOf("{");
    if (startIdx !== -1) {
      let depth = 0;
      let inStr = false;
      let escaped = false;
      for (let i = startIdx; i < cleaned.length; i += 1) {
        const ch = cleaned[i];
        if (escaped) {
          escaped = false;
          continue;
        }
        if (ch === "\\" && inStr) {
          escaped = true;
          continue;
        }
        if (ch === '"') {
          inStr = !inStr;
          continue;
        }
        if (!inStr) {
          if (ch === "{") depth += 1;
          else if (ch === "}") {
            depth -= 1;
            if (depth === 0) {
              try {
                return JSON.parse(cleaned.slice(startIdx, i + 1));
              } catch {
                break;
              }
            }
          }
        }
      }
    }

    const arrMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrMatch) {
      try {
        return JSON.parse(arrMatch[0]);
      } catch {
        // Fall through
      }
    }

    // Key-level recovery for truncated NLI JSON objects containing a verdict
    const verdictMatch = cleaned.match(/"verdict"\s*:\s*"([A-Za-z_]+)"/i);
    if (verdictMatch) {
      const confMatch = cleaned.match(/"confidence"\s*:\s*(\d+)/i);
      const chunkMatch = cleaned.match(/"chunkIndex"\s*:\s*(\d+)/i);
      const quoteMatch = cleaned.match(/"evidenceQuote"\s*:\s*"([^"]*)"/i);
      const rationaleMatch = cleaned.match(/"rationale"\s*:\s*"([^"]*)"/i);
      return {
        verdict: verdictMatch[1],
        confidence: confMatch ? Number(confMatch[1]) : 75,
        chunkIndex: chunkMatch ? Number(chunkMatch[1]) : 1,
        evidenceQuote: quoteMatch ? quoteMatch[1] : "",
        rationale: rationaleMatch
          ? rationaleMatch[1]
          : "Evaluated against retrieved document chunks.",
      };
    }

    return null;
  }
}

/**
 * Computes token usage from a Groq completion response, falling back to a
 * deterministic character-based estimate if provider usage metadata is absent.
 */
function extractTokenUsage(completion, promptText, responseText) {
  const apiTotal = Number(completion?.usage?.total_tokens || 0);
  if (Number.isFinite(apiTotal) && apiTotal > 0) {
    return Math.ceil(apiTotal);
  }
  const promptChars = String(promptText || "").length;
  const responseChars = String(responseText || "").length;
  return Math.max(1, Math.ceil((promptChars + responseChars) / 4));
}

/**
 * Returns true if a candidate line/span is purely structural Markdown formatting
 * (table headers, separator rows, or standalone bold section titles) rather than a factual claim.
 */
function isNonFactualFormattingLine(raw) {
  const s = String(raw || "").trim();
  if (!s) return true;
  if (/^\s*\|?\s*(metric|feature|item|parameter|column|source|description)\s*\|/i.test(s)) {
    return true;
  }
  if (/^[\s|\-:]+$/.test(s)) {
    return true;
  }
  if (/^\*\*[^*]+\*\*\s*:?$/.test(s)) {
    return true;
  }
  return false;
}

/**
 * Strips Markdown table pipes, separator rules, and bracketed citation markers ([1], [2])
 * from a claim string used for hybrid retrieval while keeping decimal numbers intact.
 */
function cleanClaimForRetrieval(raw) {
  return String(raw || "")
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, " ")
    .replace(/^\s*\|+|\|+\s*$/g, " ")
    .replace(/\|/g, " ")
    .replace(/\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deterministic decimal-safe sentence-splitting fallback when LLM JSON decomposition fails.
 * Never splits on periods between digits (e.g., 0.30, 0.85, 89.3%, 1.26s).
 */
function deterministicSentenceSplit(text) {
  const sentences = [];
  const parts = String(text || "")
    .split(/(?<!\d)\.(?!\d)\s+|(?<=[!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const raw of parts) {
    if (isNonFactualFormattingLine(raw)) continue;
    const cleaned = cleanClaimForRetrieval(raw);
    if (cleaned.length >= 12 && !isNonFactualFormattingLine(cleaned)) {
      sentences.push({
        claim: cleaned,
        originalSpan: raw,
      });
    }
  }

  if (sentences.length === 0 && text.trim().length > 0) {
    const fallback = text.trim();
    sentences.push({
      claim: cleanClaimForRetrieval(fallback) || fallback,
      originalSpan: fallback,
    });
  }

  return sentences.slice(0, MAX_CLAIMS);
}

/**
 * Resolves `originalSpan` so it is guaranteed to be an exact substring of `text`
 * whenever possible, enabling reliable inline highlighting on the frontend.
 */
function resolveExactOriginalSpan(text, candidateSpan, claimText) {
  if (typeof candidateSpan === "string" && candidateSpan.trim()) {
    const trimmed = candidateSpan.trim();
    if (text.includes(trimmed)) {
      return trimmed;
    }
    // Case-insensitive exact slice lookup
    const lowerIdx = text.toLowerCase().indexOf(trimmed.toLowerCase());
    if (lowerIdx !== -1) {
      return text.slice(lowerIdx, lowerIdx + trimmed.length);
    }
  }

  // Fallback: match the sentence in `text` with highest token overlap with `claimText`
  const sentences = deterministicSentenceSplit(text);
  if (sentences.length === 1) {
    return sentences[0].originalSpan;
  }

  const claimWords = new Set(
    String(claimText || "")
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 2),
  );

  let bestSpan = sentences[0]?.originalSpan || text.slice(0, 120);
  let bestOverlap = -1;
  for (const s of sentences) {
    const sWords = s.originalSpan.toLowerCase().split(/\W+/);
    let overlap = 0;
    for (const w of sWords) {
      if (claimWords.has(w)) overlap += 1;
    }
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestSpan = s.originalSpan;
    }
  }
  return bestSpan;
}

/**
 * Step A — Atomic Claim Decomposition
 * Validates input text and extracts 1 to 12 concise, self-contained atomic factual claims,
 * preserving each claim's exact `originalSpan` substring from `text`.
 *
 * @param {string} text
 * @returns {Promise<{ claims: Array<{ id: number, claim: string, originalSpan: string }>, tokensUsed: number }>}
 */
export async function decomposeIntoAtomicClaims(text) {
  if (typeof text !== "string" || text.trim().length === 0) {
    const err = new Error("text must be a non-empty string.");
    err.statusCode = 400;
    throw err;
  }

  const normalizedText = text.trim();
  if (normalizedText.length > MAX_TEXT_LENGTH) {
    const err = new Error(`text exceeds maximum allowed length of ${MAX_TEXT_LENGTH} characters.`);
    err.statusCode = 400;
    throw err;
  }

  const prompt = `You are a precision NLP claim extraction engine.
Split the following text into 1 to ${MAX_CLAIMS} concise, self-contained atomic factual claims.
Rules:
- Resolve pronouns so each claim stands alone without needing surrounding context.
- NEVER split decimal numbers or metrics across sentences (keep 0.30, 0.85, 89.3%, 1.26s intact).
- IGNORE Markdown table column headers (e.g., "| Metric | Description | Source |"), separator lines ("|---|---|"), and standalone bold/introductory section headings (e.g., "**Main results / metrics...**"); extract ONLY genuine declarative factual assertions.
- Strip leading/trailing Markdown table pipes (|, ---) and bracketed citation/footnote markers ([1], [2], [3]) from the clean "claim" string.
- Ignore pure filler, greetings, or meta-commentary with no factual assertion.
- For each claim, include "originalSpan": the EXACT verbatim substring from the input text that the claim came from.
- Return ONLY a valid JSON object with this exact shape:
{
  "claims": [
    { "claim": "string", "originalSpan": "exact substring from input text" }
  ]
}

Input Text:
"""
${normalizedText}
"""`;

  let tokensUsed = 0;
  let extracted = [];

  try {
    const completion = await createResilientGroqCompletion(groq, {
      messages: [{ role: "user", content: prompt }],
      model: AUDITOR_MODEL,
      temperature: 0.1,
      max_tokens: 900,
    });

    const rawContent = completion?.choices?.[0]?.message?.content || "";
    tokensUsed += extractTokenUsage(completion, prompt, rawContent);

    const parsed = parseJsonSafely(rawContent);
    const rawClaims = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.claims)
        ? parsed.claims
        : [];

    extracted = rawClaims
      .filter(
        (item) =>
          item &&
          typeof item.claim === "string" &&
          item.claim.trim().length > 0 &&
          !isNonFactualFormattingLine(item.claim) &&
          !isNonFactualFormattingLine(item.originalSpan)
      )
      .slice(0, MAX_CLAIMS)
      .map((item) => {
        const cleanClaim = cleanClaimForRetrieval(item.claim) || item.claim.trim();
        return {
          claim: cleanClaim,
          originalSpan: resolveExactOriginalSpan(normalizedText, item.originalSpan, cleanClaim),
        };
      })
      .filter((item) => !isNonFactualFormattingLine(item.claim) && !isNonFactualFormattingLine(item.originalSpan));
  } catch (err) {
    console.warn(`[CLAIM_AUDITOR] LLM decomposition failed, using deterministic fallback: ${err.message}`);
  }

  if (extracted.length === 0) {
    extracted = deterministicSentenceSplit(normalizedText);
  }

  const claims = extracted.slice(0, MAX_CLAIMS).map((item, idx) => ({
    id: idx + 1,
    claim: item.claim,
    originalSpan: item.originalSpan,
  }));

  return { claims, tokensUsed };
}

/**
 * Evaluates a single atomic claim against its top retrieved chunks using strict NLI entailment.
 */
async function evaluateClaimWithNLI(claimObj, chunks) {
  const formattedChunks = chunks
    .map((chunk, idx) => {
      const docName = chunk.fileName || "Document";
      const pageNum = Number(chunk.metadata?.pageNumber || 1);
      const chunkText = String(chunk.text || "").replace(/\s+/g, " ").trim().slice(0, 1400);
      return `[Chunk ${idx + 1}] (Document: "${docName}", Page: ${pageNum})\n${chunkText}`;
    })
    .join("\n\n");

  const prompt = `You are a strict Natural Language Inference (NLI) fact-verification auditor.
Evaluate the Claim ONLY against the provided PDF Evidence Chunks. Do not use outside knowledge.

Claim:
"${claimObj.claim}"

PDF Evidence Chunks:
${formattedChunks}

Classify the claim into exactly one verdict:
- "VERIFIED": Fully supported by the evidence chunks.
- "PARTIAL": Some parts are supported, but key details, qualifiers, or scope are missing or only partially backed.
- "CONTRADICTED": Directly contradicted by the evidence (e.g., mismatched numbers, dates, entities, or inverted conclusions).
- "UNVERIFIED": The provided chunks do not contain enough information to confirm or deny the claim.

Return ONLY a valid JSON object with this exact shape:
{
  "verdict": "VERIFIED" | "PARTIAL" | "CONTRADICTED" | "UNVERIFIED",
  "confidence": 0-100,
  "chunkIndex": 1-${chunks.length} or null,
  "evidenceQuote": "verbatim 1-2 sentence excerpt copied directly from the matched chunk (empty string if UNVERIFIED)",
  "rationale": "concise 1-sentence explanation comparing the claim against the PDF evidence; explicitly call out mismatched numbers, dates, or inverted conclusions if CONTRADICTED"
}`;

  const completion = await createResilientGroqCompletion(groq, {
    messages: [{ role: "user", content: prompt }],
    model: AUDITOR_MODEL,
    temperature: 0.0,
    max_tokens: 700,
  });

  const rawContent = completion?.choices?.[0]?.message?.content || "";
  const tokensUsed = extractTokenUsage(completion, prompt, rawContent);
  const parsed = parseJsonSafely(rawContent);

  if (!parsed || typeof parsed !== "object") {
    const topChunk = chunks[0];
    return {
      verdict: "UNVERIFIED",
      confidence: 0,
      documentId: topChunk?.documentId ? String(topChunk.documentId) : "",
      documentName: topChunk?.fileName || "",
      page: Number(topChunk?.metadata?.pageNumber || 1),
      evidenceQuote: "",
      rationale: "Unable to parse entailment verdict from evidence.",
      tokensUsed,
    };
  }

  const normalizedParsed = {
    verdict: parsed.verdict ?? parsed.Verdict ?? parsed.status ?? "UNVERIFIED",
    confidence: parsed.confidence ?? parsed.Confidence ?? parsed.score,
    chunkIndex: parsed.chunkIndex ?? parsed.chunk_index ?? parsed.chunk,
    evidenceQuote:
      parsed.evidenceQuote ?? parsed.evidence_quote ?? parsed.evidence ?? parsed.quote ?? "",
    rationale: parsed.rationale ?? parsed.Rationale ?? parsed.explanation ?? "",
  };

  const rawVerdict = String(normalizedParsed.verdict || "UNVERIFIED").toUpperCase().trim();
  const verdict = ALLOWED_VERDICTS.has(rawVerdict) ? rawVerdict : "UNVERIFIED";

  const rawConfidence = Number(normalizedParsed.confidence);
  const confidence = Number.isFinite(rawConfidence)
    ? Math.max(0, Math.min(100, Math.round(rawConfidence)))
    : verdict === "UNVERIFIED"
      ? 0
      : 75;

  const chunkIdxNum = Number(normalizedParsed.chunkIndex);
  const matchedChunk =
    Number.isInteger(chunkIdxNum) && chunkIdxNum >= 1 && chunkIdxNum <= chunks.length
      ? chunks[chunkIdxNum - 1]
      : chunks[0];

  const isUnverified = verdict === "UNVERIFIED";
  const page = matchedChunk ? Number(matchedChunk.metadata?.pageNumber || 1) : null;
  const documentId = matchedChunk?.documentId ? String(matchedChunk.documentId) : "";
  const documentName = matchedChunk?.fileName || "";
  const citation =
    !isUnverified && documentName && page ? `[${documentName} • Page ${page}]` : null;

  return {
    verdict,
    confidence: isUnverified ? Math.min(confidence, 30) : confidence,
    documentId: isUnverified ? "" : documentId,
    documentName: isUnverified ? "" : documentName,
    page: isUnverified ? null : page,
    citation,
    evidenceQuote: isUnverified ? "" : String(normalizedParsed.evidenceQuote || "").trim(),
    rationale:
      String(normalizedParsed.rationale || "").trim() ||
      "Evaluated against retrieved document chunks.",
    tokensUsed,
  };
}

/**
 * Step B — Parallel Hybrid Retrieval & Strict NLI Entailment
 * Runs hybrid retrieval in parallel for every atomic claim scoped to `userId`
 * (and optional `documentIds`), then verifies grounded claims against their top 3 chunks.
 *
 * @param {Array<{ id: number, claim: string, originalSpan: string }>} claims
 * @param {{ userId: string|import("mongoose").Types.ObjectId, documentIds?: string[] }} options
 * @returns {Promise<{ verifiedClaims: Array<object>, tokensUsed: number }>}
 */
export async function verifyClaimsAgainstVault(claims, { userId, documentIds = [] } = {}) {
  if (!userId) {
    throw new Error("userId is required for verifyClaimsAgainstVault.");
  }

  if (!Array.isArray(claims) || claims.length === 0) {
    return { verifiedClaims: [], tokensUsed: 0 };
  }

  // Batch-embed all atomic claims in a single ONNX MiniLM-L6-v2 pass
  let claimVectors = [];
  try {
    claimVectors = await getLocalEmbeddingsBatch(
      claims.map((c) => c.claim),
      16,
    );
  } catch (embedErr) {
    console.warn(`[CLAIM_AUDITOR] Batch embedding failed, continuing with lexical RRF: ${embedErr.message}`);
    claimVectors = claims.map(() => null);
  }

  const retriever = retrieveRelevantChunks || hybridSearch;

  // Run hybrid retrieval in parallel for all claims
  const retrievedPerClaim = await Promise.all(
    claims.map((claimObj, idx) =>
      retriever({
        queryText: claimObj.claim,
        userId,
        documentIds: Array.isArray(documentIds) && documentIds.length > 0 ? documentIds : undefined,
        queryVector: Array.isArray(claimVectors[idx]) ? claimVectors[idx] : undefined,
        limit: TOP_CHUNKS_PER_CLAIM,
        minSimilarity: 0.35,
      }),
    ),
  );

  let totalTokens = 0;

  // Evaluate each claim in parallel (short-circuiting ungrounded claims without LLM)
  const verifiedClaims = await Promise.all(
    claims.map(async (claimObj, idx) => {
      const chunks = Array.isArray(retrievedPerClaim[idx]) ? retrievedPerClaim[idx] : [];
      const topScore = chunks.length > 0 ? Number(chunks[0]?.score || 0) : 0;

      if (chunks.length === 0 || topScore < GROUNDING_THRESHOLD) {
        return {
          id: claimObj.id,
          claim: claimObj.claim,
          originalSpan: claimObj.originalSpan,
          verdict: "UNVERIFIED",
          confidence: 0,
          documentId: "",
          documentName: "",
          page: null,
          citation: null,
          evidenceQuote: "",
          rationale: "No supporting evidence found in the selected PDFs.",
        };
      }

      const topChunks = chunks.slice(0, TOP_CHUNKS_PER_CLAIM);
      const nliResult = await evaluateClaimWithNLI(claimObj, topChunks);
      totalTokens += nliResult.tokensUsed || 0;

      return {
        id: claimObj.id,
        claim: claimObj.claim,
        originalSpan: claimObj.originalSpan,
        verdict: nliResult.verdict,
        confidence: nliResult.confidence,
        documentId: nliResult.documentId,
        documentName: nliResult.documentName,
        page: nliResult.page,
        citation: nliResult.citation,
        evidenceQuote: nliResult.evidenceQuote,
        rationale: nliResult.rationale,
      };
    }),
  );

  return { verifiedClaims, tokensUsed: totalTokens };
}

/**
 * Step C — Deterministic Trust Score & Full Audit Pipeline
 * Orchestrates decomposition, parallel hybrid verification, and trust score calculation.
 *
 * @param {{ text: string, userId: string|import("mongoose").Types.ObjectId, documentIds?: string[] }} params
 */
export async function auditClaims({ text, userId, documentIds = [] }) {
  const startedAt = Date.now();

  const { claims, tokensUsed: decompositionTokens } = await decomposeIntoAtomicClaims(text);
  const { verifiedClaims, tokensUsed: verificationTokens } = await verifyClaimsAgainstVault(
    claims,
    { userId, documentIds },
  );

  let verified = 0;
  let partial = 0;
  let contradicted = 0;
  let unverified = 0;

  for (const item of verifiedClaims) {
    if (item.verdict === "VERIFIED") verified += 1;
    else if (item.verdict === "PARTIAL") partial += 1;
    else if (item.verdict === "CONTRADICTED") contradicted += 1;
    else unverified += 1;
  }

  const totalClaims = verifiedClaims.length;
  const trustScore = Math.round(
    ((verified * 1.0 + partial * 0.5) / Math.max(totalClaims, 1)) * 100,
  );
  const latencyMs = Date.now() - startedAt;

  return {
    trustScore,
    summary: {
      totalClaims,
      verified,
      partial,
      contradicted,
      unverified,
    },
    claims: verifiedClaims,
    latencyMs,
    tokensUsed: decompositionTokens + verificationTokens,
  };
}
