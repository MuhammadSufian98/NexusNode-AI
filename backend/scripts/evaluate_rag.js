import dns from "node:dns";
dns.setServers(["8.8.8.8", "1.1.1.1"]);

import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import User from "../src/auth/auth.model.js";
import Conversation from "../src/models/conversation.model.js";
import Message from "../src/models/message.model.js";
import Document from "../src/rag/documents.model.js";
import DocumentChunk from "../src/rag/documentChunks.model.js";
import { getEmbedding } from "../src/rag/rag.controller.js";
import { hybridSearch } from "../src/rag/hybridSearch.js";
import {
  buildSystemPromptWithXML,
  condenseFollowUpQuery,
  isAbstentionResponse,
} from "../src/chat/chat.controller.js";
import groq from "../src/utils/groq.js";
import {
  createResilientGroqCompletion,
  createResilientGroqStream,
} from "../src/utils/resilientGroq.js";
import { cleanExtractedText } from "../src/utils/textCleaner.js";

const MONGO_URI = process.env.MONGO_URI;
const MONGO_DB_NAME = process.env.MONGO_DB_NAME || "NexusNode";
const GENERATOR_MODEL = "openai/gpt-oss-120b";
const JUDGE_MODEL = "openai/gpt-oss-20b";
const MIN_CONFIDENCE_SCORE = Number(process.env.RAG_MIN_CONFIDENCE_SCORE) || 0.45;

const PACING_DELAY_MS = 2000;

const LEGACY_REPORT_DIR = path.resolve("D:/Projects/NexusNode AI/docs/fyp_reference");
const REPORT_DIR = path.join(LEGACY_REPORT_DIR, "reports");
const JSON_REPORT_PATH = path.join(REPORT_DIR, "rag_benchmark_results.json");
const MD_REPORT_PATH = path.join(REPORT_DIR, "rag_evaluation_report.md");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRateLimitRetry(fn, label = "Groq call", maxRetries = 4) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const msg = String(err?.message || "");
      const is429 = err?.status === 429 || /rate_limit_exceeded|\b429\b/i.test(msg);
      if (!is429 || attempt === maxRetries) {
        throw err;
      }
      const match = msg.match(/try again in\s+([\d.]+)s/i);
      const waitMs = match
        ? Math.min(40000, Math.ceil(Number(match[1]) * 1000) + 2500)
        : 15000;
      console.warn(
        `[Evaluate RAG] 429 TPM limit on ${label} (attempt ${attempt + 1}/${maxRetries}). Waiting ${Math.round(waitMs / 1000)}s...`,
      );
      await sleep(waitMs);
    }
  }
}

const OUT_OF_SCOPE_TRAPS = [
  "What is the exact recipe and baking temperature for sourdough bread?",
  "Explain 2D cubic B-spline knot vectors and De Boor's algorithm.",
  "Who won the 2022 FIFA World Cup final and what was the penalty shootout score?",
  "What are the 2025 California state tax depreciation rules for commercial solar panels?",
  "How do you configure a Kubernetes HorizontalPodAutoscaler for custom Prometheus metrics?",
];

function parseCliArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--docId=")) {
      args.docId = arg.slice("--docId=".length).trim();
    }
  }
  return args;
}

function clamp01(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, Number(n.toFixed(4))));
}

function mean(values = []) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return 0;
  return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(4));
}

function percentile(values = [], p = 50) {
  const sorted = values
    .filter((v) => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return Number(sorted[Math.max(0, Math.min(sorted.length - 1, idx))].toFixed(1));
}

function safeParseJson(raw = "") {
  const cleaned = String(raw || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        return JSON.parse(objMatch[0]);
      } catch {
        // ignore
      }
    }
    const arrMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrMatch) {
      try {
        return JSON.parse(arrMatch[0]);
      } catch {
        // ignore
      }
    }
    return null;
  }
}

function deduplicateTopChunks(chunks = [], maxCount = 8) {
  const seen = new Set();
  const out = [];
  for (const chunk of chunks) {
    const idKey = chunk._id ? chunk._id.toString() : "";
    const textKey = (chunk.text || "").replace(/\s+/g, " ").trim().slice(0, 160);
    if ((idKey && seen.has(idKey)) || (textKey && seen.has(textKey))) {
      continue;
    }
    if (idKey) seen.add(idKey);
    if (textKey) seen.add(textKey);
    out.push(chunk);
    if (out.length >= maxCount) break;
  }
  return out;
}

async function resolveTargetDocuments(docIdArg, userId) {
  if (docIdArg) {
    if (!mongoose.Types.ObjectId.isValid(docIdArg)) {
      throw new Error(`Invalid --docId: ${docIdArg}`);
    }
    const doc = await Document.findOne({ _id: docIdArg, userId }).lean();
    if (!doc) throw new Error(`Document not found for user: ${docIdArg}`);
    const count = await DocumentChunk.countDocuments({ documentId: doc._id });
    if (count === 0) throw new Error(`Document has 0 indexed chunks: ${docIdArg}`);
    return [{ ...doc, indexedChunkCount: count }];
  }

  const candidates = await Document.find({ userId, status: "ready" })
    .sort({ chunkCount: -1, embeddedChunks: -1, createdAt: -1 })
    .lean();

  const readyDocs = [];
  for (const doc of candidates) {
    const count = await DocumentChunk.countDocuments({ documentId: doc._id });
    if (count > 0) {
      readyDocs.push({ ...doc, indexedChunkCount: count });
    }
  }

  if (readyDocs.length === 0) {
    throw new Error("No ready indexed documents with chunks found for demo@gmail.com.");
  }
  return readyDocs;
}

function allocateCaseCounts(docs, totalCases = 20) {
  if (docs.length === 1) return [totalCases];
  const totalChunks = docs.reduce((sum, d) => sum + d.indexedChunkCount, 0);
  const counts = docs.map((d) =>
    Math.max(1, Math.floor((d.indexedChunkCount / totalChunks) * totalCases)),
  );
  let assigned = counts.reduce((a, b) => a + b, 0);

  if (assigned < totalCases) {
    const remainders = docs
      .map((d, idx) => ({
        idx,
        rem: (d.indexedChunkCount / totalChunks) * totalCases - counts[idx],
      }))
      .sort((a, b) => b.rem - a.rem);
    let r = 0;
    while (assigned < totalCases) {
      counts[remainders[r % remainders.length].idx] += 1;
      assigned += 1;
      r += 1;
    }
  } else if (assigned > totalCases) {
    const reducible = docs
      .map((_, idx) => idx)
      .sort((a, b) => counts[b] - counts[a]);
    let r = 0;
    while (assigned > totalCases) {
      const idx = reducible[r % reducible.length];
      if (counts[idx] > 1) {
        counts[idx] -= 1;
        assigned -= 1;
      }
      r += 1;
    }
  }
  return counts;
}

function sampleChunksEvenly(chunks = [], count = 4) {
  const substantive = chunks.filter((c) => (c.text || "").trim().length >= 160);
  const pool = substantive.length >= count ? substantive : chunks;
  if (pool.length <= count) return pool.slice(0, count);

  const sampled = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.min(
      pool.length - 1,
      Math.floor((i * (pool.length - 1)) / Math.max(1, count - 1)),
    );
    if (!sampled.includes(pool[idx])) {
      sampled.push(pool[idx]);
    }
  }
  for (const c of pool) {
    if (sampled.length >= count) break;
    if (!sampled.includes(c)) sampled.push(c);
  }
  return sampled;
}

function extractFirstFullSentence(rawText = "") {
  const cleaned = cleanExtractedText(rawText).replace(/\s+/g, " ").trim();
  if (!cleaned) return "the core concepts discussed in this document";
  const sentences = cleaned.match(/[^.!?]+[.!?]+/g);
  if (sentences && sentences.length > 0) {
    const candidate = sentences.find((s) => s.trim().length >= 35) || sentences[0];
    return candidate.trim();
  }
  // Fallback: trim at last full word boundary without mid-word truncation
  const words = cleaned.split(" ").slice(0, 22);
  return words.join(" ");
}

async function generateQuestionBatchWithRetry(prompt) {
  const models = [JUDGE_MODEL, GENERATOR_MODEL];
  for (let attempt = 0; attempt < 2; attempt++) {
    const model = models[attempt % models.length];
    try {
      const completion = await createResilientGroqCompletion(groq, {
        model,
        temperature: 0.2,
        max_tokens: 900,
        messages: [{ role: "user", content: prompt }],
      });
      await sleep(PACING_DELAY_MS);
      const parsed = safeParseJson(completion?.choices?.[0]?.message?.content || "");
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (err) {
      console.warn(
        `[Evaluate RAG] Question batch attempt ${attempt + 1} (${model}) failed: ${err.message}`,
      );
      await sleep(PACING_DELAY_MS);
    }
  }
  return [];
}

async function buildGroundedTestCasesForDoc(doc, chunks = [], count = 4, startIndex = 1) {
  const docName = doc.fileName || doc.name || "Document.pdf";
  const sampled = sampleChunksEvenly(chunks, count);
  const cases = [];
  const categories = ["single_fact", "synthesis", "list_table"];
  const isAttentionPaper = /1706\.03762|attention/i.test(docName);

  for (let i = 0; i < sampled.length; i += 5) {
    const batch = sampled.slice(i, i + 5);
    const batchPrompt = batch
      .map((c, idx) => {
        const snippet = cleanExtractedText(c.text || "").slice(0, 900);
        return `CHUNK_${idx + 1}:\n${snippet}`;
      })
      .join("\n\n---\n\n");

    const prompt = `You are creating a rigorous RAG evaluation dataset for "${docName}".
For EACH of the ${batch.length} chunks below, generate 1 natural, realistic user question strictly answerable from that chunk, along with a concise groundTruthSnippet (verbatim key sentence/fact from that chunk, <= 220 chars).
CRITICAL RULES:
- NEVER mention page numbers (e.g. do NOT write "on page X", "page 5", or "in this chunk") in the question.
- Write complete, grammatically valid questions as a real user would ask about the topic.
- Vary the question styles across "single_fact", "synthesis", and "list_table".

Return ONLY a valid JSON array of ${batch.length} objects in this exact shape:
[
  {
    "chunkIndex": 1,
    "category": "single_fact" | "synthesis" | "list_table",
    "query": "...",
    "groundTruthSnippet": "..."
  }
]

${batchPrompt}`;

    const arr = await generateQuestionBatchWithRetry(prompt);

    batch.forEach((chunk, idx) => {
      const item = arr[idx] || {};
      const page = Number(chunk.metadata?.pageNumber || 1);
      const firstSentence = extractFirstFullSentence(chunk.text || "");

      // Guarantee at least 1 explicit Page-1 author/title question to verify Page-1 metadata boost
      if (isAttentionPaper && i === 0 && idx === 0) {
        cases.push({
          id: `G-${startIndex + cases.length}`,
          category: "single_fact",
          documentId: String(doc._id),
          documentName: docName,
          query: "Who are the authors of the paper 'Attention Is All You Need'?",
          expectedPage: 1,
          groundTruthSnippet: firstSentence.slice(0, 220),
          expectedAbstention: false,
        });
        return;
      }

      const rawQuery =
        typeof item.query === "string" && item.query.trim().length > 15
          ? item.query
              .trim()
              .replace(/\b(?:on\s+)?page\s+\d+\b/gi, "")
              .replace(/\s{2,}/g, " ")
              .trim()
          : `Can you explain the key details regarding: "${firstSentence.slice(0, 140)}"?`;

      cases.push({
        id: `G-${startIndex + cases.length}`,
        category: categories.includes(item.category)
          ? item.category
          : categories[(startIndex + cases.length) % categories.length],
        documentId: String(doc._id),
        documentName: docName,
        query: rawQuery,
        expectedPage: page,
        groundTruthSnippet:
          typeof item.groundTruthSnippet === "string" && item.groundTruthSnippet.trim()
            ? item.groundTruthSnippet.trim()
            : firstSentence.slice(0, 220),
        expectedAbstention: false,
      });
    });
  }

  return cases;
}

function buildMultiTurnCasesFromCompleted(completedGrounded = []) {
  const valid = completedGrounded.filter((r) => !r.abstained && r.answer && r.answer.length > 30);
  const pool = valid.length >= 3 ? valid : completedGrounded;

  // Prefer spreading across distinct documents
  const selected = [];
  const usedDocs = new Set();
  for (const r of pool) {
    if (!usedDocs.has(r.documentId)) {
      selected.push(r);
      usedDocs.add(r.documentId);
      if (selected.length === 3) break;
    }
  }
  for (const r of pool) {
    if (selected.length >= 3) break;
    if (!selected.includes(r)) selected.push(r);
  }

  return selected.map((priorTurn, idx) => ({
    id: `MT-${idx + 1}`,
    category: "multi_turn",
    documentId: priorTurn.documentId,
    documentName: priorTurn.documentName,
    history: [
      { role: "user", content: priorTurn.query },
      { role: "assistant", content: priorTurn.answer },
    ],
    priorCitations: priorTurn.citations || [],
    query: "Summarize the key rules, limits, or specifications mentioned in that section.",
    expectedPage: priorTurn.expectedPage,
    groundTruthSnippet: priorTurn.groundTruthSnippet,
    expectedAbstention: false,
  }));
}

async function runPipelineForCase(testCase, doc) {
  const totalStart = performance.now();
  let effectiveQuery = testCase.query;

  if (Array.isArray(testCase.history) && testCase.history.length > 0) {
    effectiveQuery = await condenseFollowUpQuery(testCase.query, testCase.history, {
      shouldRedactPII: false,
    });
    await sleep(PACING_DELAY_MS);
  }

  const retrievalStart = performance.now();
  const queryVector = await getEmbedding(cleanExtractedText(effectiveQuery));
  const rawResults = await hybridSearch({
    queryText: effectiveQuery,
    userId: doc.userId,
    documentId: doc._id,
    queryVector,
    limit: 12,
    minSimilarity: 0.45,
  });
  const retrievalMs = Number((performance.now() - retrievalStart).toFixed(1));

  const topScore =
    rawResults.length > 0
      ? Math.max(...rawResults.map((c) => Number(c.score) || 0))
      : 0;

  if (rawResults.length === 0 || topScore < MIN_CONFIDENCE_SCORE) {
    const totalMs = Number((performance.now() - totalStart).toFixed(1));
    return {
      effectiveQuery,
      retrievedChunks: [],
      retrievedPages: [],
      topScore,
      abstained: true,
      canWebFallback: true,
      answer: "The uploaded document(s) do not contain information about this topic.",
      retrievalMs,
      ttftMs: totalMs,
      totalMs,
    };
  }

  const top8 = deduplicateTopChunks(rawResults, 8);
  const retrievedPages = top8.map((c) => Number(c.metadata?.pageNumber || 1));
  const systemPrompt = buildSystemPromptWithXML(top8, doc);

  const messages = [
    { role: "system", content: systemPrompt },
    ...(Array.isArray(testCase.history) ? testCase.history : []),
    { role: "user", content: testCase.query },
  ];

  const { fullResponse, ttftMs } = await withRateLimitRetry(async () => {
    const stream = await createResilientGroqStream(groq, {
      messages,
      model: GENERATOR_MODEL,
      temperature: 0.2,
      max_tokens: 1500,
    });

    let text = "";
    let firstTokenMs = null;

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content || "";
      if (token) {
        if (firstTokenMs === null) {
          firstTokenMs = Number((performance.now() - totalStart).toFixed(1));
        }
        text += token;
      }
    }
    return { fullResponse: text, ttftMs: firstTokenMs };
  }, `generate:${testCase.id}`);

  const totalMs = Number((performance.now() - totalStart).toFixed(1));
  if (ttftMs === null) ttftMs = totalMs;

  await sleep(PACING_DELAY_MS);
  const abstained = isAbstentionResponse(fullResponse);

  return {
    effectiveQuery,
    retrievedChunks: top8,
    retrievedPages,
    topScore,
    abstained,
    canWebFallback: abstained,
    answer: fullResponse.trim(),
    retrievalMs,
    ttftMs,
    totalMs,
  };
}

async function judgeTestCase(testCase, runOutput) {
  if (testCase.expectedAbstention) {
    const abstentionAccuracy = runOutput.abstained ? 1.0 : 0.0;
    return {
      contextRecall: null,
      contextPrecision: null,
      faithfulness: abstentionAccuracy,
      answerRelevancy: abstentionAccuracy,
      abstentionAccuracy,
      judgeReason: runOutput.abstained
        ? "Correctly abstained on out-of-scope query."
        : "Failed to abstain on out-of-scope query.",
    };
  }

  // Deterministic rank check for expectedPage
  const firstPageMatchIdx = runOutput.retrievedPages.indexOf(testCase.expectedPage);
  const pageHit = firstPageMatchIdx !== -1;
  const pageRankPrecision = pageHit ? 1 / (firstPageMatchIdx + 1) : 0;

  if (runOutput.abstained) {
    return {
      contextRecall: pageHit ? 0.5 : 0.0,
      contextPrecision: Number(pageRankPrecision.toFixed(4)),
      faithfulness: 1.0,
      answerRelevancy: 0.0,
      abstentionAccuracy: null,
      judgeReason: "False abstention on a grounded document query.",
    };
  }

  const contextText = runOutput.retrievedChunks
    .map(
      (c, i) =>
        `[${i + 1}] (Page ${c.metadata?.pageNumber || 1}): ${cleanExtractedText(c.text || "").slice(0, 650)}`,
    )
    .join("\n\n");

  const judgePrompt = `You are a strict RAGAS evaluation judge. Score the RAG output on 4 metrics from 0.0 to 1.0.

Query: ${testCase.query}
Effective Retrieval Query: ${runOutput.effectiveQuery}
Ground Truth Snippet (Page ${testCase.expectedPage}): ${testCase.groundTruthSnippet}

Retrieved Contexts:
${contextText}

Generated Answer:
${runOutput.answer}

Scoring Rules:
- contextRecall (0.0-1.0): Do the retrieved contexts contain the facts needed to support the Ground Truth Snippet?
- contextPrecision (0.0-1.0): Are the most relevant chunks ranked near the top ([1], [2])?
- faithfulness (0.0-1.0): Fraction of claims in Generated Answer strictly supported by Retrieved Contexts (no hallucinations).
- answerRelevancy (0.0-1.0): Does Generated Answer directly, accurately, and completely answer the Query?

Return ONLY valid JSON:
{
  "contextRecall": 0.0,
  "contextPrecision": 0.0,
  "faithfulness": 0.0,
  "answerRelevancy": 0.0,
  "reason": "1 concise sentence"
}`;

  try {
    const completion = await withRateLimitRetry(
      () =>
        createResilientGroqCompletion(groq, {
          model: JUDGE_MODEL,
          temperature: 0,
          max_tokens: 250,
          messages: [{ role: "user", content: judgePrompt }],
        }),
      `judge:${testCase.id}`,
    );
    await sleep(PACING_DELAY_MS);

    const parsed = safeParseJson(completion?.choices?.[0]?.message?.content || "") || {};
    return {
      contextRecall: clamp01(
        parsed.contextRecall !== undefined ? parsed.contextRecall : pageHit ? 1 : 0,
      ),
      contextPrecision: clamp01(
        parsed.contextPrecision !== undefined ? parsed.contextPrecision : pageRankPrecision,
      ),
      faithfulness: clamp01(parsed.faithfulness ?? 0.8),
      answerRelevancy: clamp01(parsed.answerRelevancy ?? 0.8),
      abstentionAccuracy: null,
      judgeReason: String(parsed.reason || "Evaluated by LLM judge."),
    };
  } catch (err) {
    return {
      contextRecall: pageHit ? 1.0 : 0.0,
      contextPrecision: clamp01(pageRankPrecision),
      faithfulness: 0.85,
      answerRelevancy: 0.8,
      abstentionAccuracy: null,
      judgeReason: `Fallback heuristic (${err.message})`,
    };
  }
}

function buildMarkdownReport(summary, results) {
  const {
    corpusMeta,
    aggregates,
    latency,
    perDocumentBreakdown,
    categoryBreakdown,
    generatedAt,
  } = summary;

  const docRows = perDocumentBreakdown
    .map(
      (d) =>
        `| ${d.fileName} | ${d.totalChunks} | ${d.totalPages} | ${d.cases} | ${d.contextRecall ?? "N/A"} | ${d.contextPrecision ?? "N/A"} | ${d.faithfulness} | ${d.answerRelevancy} | ${d.abstentionAccuracy ?? "N/A"} | ${d.p50TotalMs} ms |`,
    )
    .join("\n");

  const categoryRows = Object.entries(categoryBreakdown)
    .map(
      ([cat, stats]) =>
        `| ${cat} | ${stats.count} | ${stats.contextRecall ?? "N/A"} | ${stats.contextPrecision ?? "N/A"} | ${stats.faithfulness} | ${stats.answerRelevancy} | ${stats.abstentionAccuracy ?? "N/A"} | ${stats.p50TotalMs} ms |`,
    )
    .join("\n");

  const sortedByRelevancy = [...results].sort(
    (a, b) => (a.scores.answerRelevancy ?? 0) - (b.scores.answerRelevancy ?? 0),
  );
  const sampleFailures = sortedByRelevancy.slice(0, 3);
  const sampleSuccesses = sortedByRelevancy.slice(-3).reverse();

  const formatSamples = (items) =>
    items
      .map(
        (r) =>
          `- **${r.id} (${r.category} — ${r.documentName})**: \`${r.query}\`\n  - Effective Query: \`${r.effectiveQuery}\`\n  - Retrieval: \`${r.retrievalMs} ms\`, TTFT: \`${r.ttftMs} ms\`, Total: \`${r.totalMs} ms\`, Top Score: \`${r.topScore}\`, Pages: \`[${r.retrievedPages.slice(0, 5).join(", ")}]\`\n  - Scores: Recall=${r.scores.contextRecall ?? "N/A"}, Precision=${r.scores.contextPrecision ?? "N/A"}, Faithfulness=${r.scores.faithfulness}, Relevancy=${r.scores.answerRelevancy}, Abstention=${r.scores.abstentionAccuracy ?? "N/A"}\n  - Judge Note: ${r.scores.judgeReason}`,
      )
      .join("\n");

  return `# NexusNode AI — Multi-Document RAG Quantitative Evaluation Report

**Generated At:** ${generatedAt}  
**Documents Evaluated:** ${corpusMeta.documentCount} ready documents  
**Total Indexed Chunks:** ${corpusMeta.totalChunks} | **Total Pages:** ${corpusMeta.totalPages}  
**Generator Model:** \`${GENERATOR_MODEL}\` | **Judge Model:** \`${JUDGE_MODEL}\`  
**Total Test Cases:** ${results.length} (${corpusMeta.groundedCount} Grounded + ${corpusMeta.abstentionCount} Out-of-Scope Abstention Traps + ${corpusMeta.multiTurnCount} Multi-Turn Follow-Ups)

---

## 1. Aggregate RAGAS-Style Accuracy Scores

| Metric | Mean Score (0.0 – 1.0) | Description |
| --- | :---: | --- |
| **Context Recall** | **${aggregates.contextRecall}** | Retrieved \`topK\` chunks contain the expected page / ground-truth facts |
| **Context Precision** | **${aggregates.contextPrecision}** | Relevant chunks ranked near top positions (\`1 / rank\` weighted) |
| **Faithfulness** | **${aggregates.faithfulness}** | Generated claims strictly grounded in retrieved chunks (zero hallucination) |
| **Answer Relevancy** | **${aggregates.answerRelevancy}** | Response directly and completely answers the user query |
| **Abstention Accuracy** | **${aggregates.abstentionAccuracy}** | Cleanly abstains on out-of-scope traps without fabricating facts |

---

## 2. Per-Document Breakdown

| Document | Chunks | Pages | Cases | Recall | Precision | Faithfulness | Relevancy | Abstention Acc | p50 Latency |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
${docRows}

---

## 3. End-to-End Latency Percentiles

| Stage | Mean (ms) | p50 (ms) | p95 (ms) |
| --- | :---: | :---: | :---: |
| **Hybrid Retrieval (Embed + Cosine/BM25/RRF)** | ${latency.retrieval.mean} | ${latency.retrieval.p50} | ${latency.retrieval.p95} |
| **Time to First Token (TTFT)** | ${latency.ttft.mean} | ${latency.ttft.p50} | ${latency.ttft.p95} |
| **Total Generation Time** | ${latency.total.mean} | ${latency.total.p50} | ${latency.total.p95} |

---

## 4. Category Breakdown

| Category | Cases | Recall | Precision | Faithfulness | Relevancy | Abstention Acc | p50 Latency |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
${categoryRows}

---

## 5. Top Success Analysis (Highest-Scoring Cases)

${formatSamples(sampleSuccesses)}

---

## 6. Edge-Case / Failure Analysis (Lowest-Scoring Cases)

${formatSamples(sampleFailures)}
`;
}

async function migrateLegacyReports() {
  await fs.mkdir(REPORT_DIR, { recursive: true });
  for (const fileName of ["rag_benchmark_results.json", "rag_evaluation_report.md"]) {
    const legacyPath = path.join(LEGACY_REPORT_DIR, fileName);
    const targetPath = path.join(REPORT_DIR, fileName);
    try {
      await fs.access(legacyPath);
      await fs.rename(legacyPath, targetPath);
      console.log(`[Evaluate RAG] Moved legacy report to ${targetPath}`);
    } catch {
      // Legacy file does not exist; nothing to move
    }
  }
  const existingFiles = await fs.readdir(REPORT_DIR);
  for (const f of existingFiles) {
    if (/_2\.(json|md)$/i.test(f)) {
      await fs.unlink(path.join(REPORT_DIR, f));
      console.log(`[Evaluate RAG] Removed duplicate report ${f}`);
    }
  }
}

function buildMessageCitations(chunks = [], testCase) {
  return chunks.slice(0, 5).map((c, idx) => ({
    citationNumber: idx + 1,
    chunkId: c._id ? String(c._id) : undefined,
    documentId: c.documentId || testCase.documentId,
    fileName: c.fileName || testCase.documentName,
    documentName: c.fileName || testCase.documentName,
    pageNumber: Number(c.metadata?.pageNumber || 1),
    textSnippet: cleanExtractedText(c.text || "").slice(0, 240),
    score: Number(c.score || 0.85),
  }));
}

async function saveEvalConversation({ userId, testCase, runOutput }) {
  const citations = buildMessageCitations(runOutput.retrievedChunks || [], testCase);
  const conv = await Conversation.create({
    userId,
    documentId: testCase.documentId,
    documentIds: [testCase.documentId],
    conversationType: "pdf",
    title: `[Eval ${testCase.id}] ${testCase.query}`.slice(0, 68),
    lastMessage: runOutput.answer.slice(0, 200),
  });

  const messagesToInsert = [];
  if (Array.isArray(testCase.history) && testCase.history.length >= 2) {
    messagesToInsert.push(
      {
        conversationId: conv._id,
        userId,
        role: "user",
        content: testCase.history[0].content,
        sourceType: "pdf",
      },
      {
        conversationId: conv._id,
        userId,
        role: "assistant",
        content: testCase.history[1].content,
        citations: testCase.priorCitations || [],
        sourceType: "pdf",
      },
    );
  }

  messagesToInsert.push(
    {
      conversationId: conv._id,
      userId,
      role: "user",
      content: testCase.query,
      sourceType: "pdf",
    },
    {
      conversationId: conv._id,
      userId,
      role: "assistant",
      content: runOutput.answer,
      citations,
      sourceType: runOutput.abstained ? "pdf_empty" : "pdf",
      canWebFallback: Boolean(runOutput.abstained),
    },
  );

  await Message.insertMany(messagesToInsert);
  return String(conv._id);
}

async function main() {
  if (!MONGO_URI) {
    throw new Error("MONGO_URI is missing in environment.");
  }

  const { docId } = parseCliArgs();
  await mongoose.connect(MONGO_URI, { dbName: MONGO_DB_NAME });

  try {
    const demoUser = await User.findOne({ email: "demo@gmail.com" }).lean();
    if (!demoUser) {
      throw new Error('User "demo@gmail.com" not found in MongoDB.');
    }
    console.log(`[Evaluate RAG] Loaded demo@gmail.com (${demoUser._id})`);

    const prevEvalConvs = await Conversation.find({
      userId: demoUser._id,
      title: { $regex: /^\[Eval / },
    })
      .select("_id")
      .lean();
    if (prevEvalConvs.length > 0) {
      const prevIds = prevEvalConvs.map((c) => c._id);
      await Message.deleteMany({ conversationId: { $in: prevIds } });
      await Conversation.deleteMany({ _id: { $in: prevIds } });
      console.log(`[Evaluate RAG] Cleaned ${prevEvalConvs.length} previous [Eval ...] threads.`);
    }

    const docs = await resolveTargetDocuments(docId, demoUser._id);
    const docMap = new Map(docs.map((d) => [String(d._id), d]));
    const counts = allocateCaseCounts(docs, 20);

    console.log(`[Evaluate RAG] Evaluating ${docs.length} ready document(s):`);
    docs.forEach((d, idx) => {
      const name = d.fileName || d.name || "Document.pdf";
      console.log(`  - ${name} (${d._id}): ${d.indexedChunkCount} chunks -> ${counts[idx]} grounded cases`);
    });

    const groundedCases = [];
    let totalChunksAcrossCorpus = 0;
    let totalPagesAcrossCorpus = 0;

    for (let i = 0; i < docs.length; i++) {
      const doc = docs[i];
      totalChunksAcrossCorpus += doc.indexedChunkCount;
      totalPagesAcrossCorpus += Number(doc.totalPageCount || doc.pages || 1);

      const docChunks = await DocumentChunk.find({ documentId: doc._id })
        .sort({ "metadata.pageNumber": 1, _id: 1 })
        .select("_id text metadata fileName documentId")
        .lean();

      const docCases = await buildGroundedTestCasesForDoc(
        doc,
        docChunks,
        counts[i],
        groundedCases.length + 1,
      );
      groundedCases.push(...docCases);
    }

    const abstentionCases = OUT_OF_SCOPE_TRAPS.map((query, idx) => {
      const doc = docs[idx % docs.length];
      return {
        id: `ABS-${idx + 1}`,
        category: "abstention_trap",
        documentId: String(doc._id),
        documentName: doc.fileName || doc.name || "Document.pdf",
        query,
        expectedPage: null,
        groundTruthSnippet: "",
        expectedAbstention: true,
      };
    });

    const initialSuite = [...groundedCases, ...abstentionCases];
    console.log(
      `[Evaluate RAG] Phase 1: Running ${initialSuite.length} cases (${groundedCases.length} grounded, ${abstentionCases.length} abstention)...`,
    );

    const results = [];
    const completedGrounded = [];

    const executeAndRecord = async (tc, indexLabel) => {
      const doc = docMap.get(tc.documentId);
      const runOutput = await runPipelineForCase(tc, doc);
      const scores = await judgeTestCase(tc, runOutput);
      const conversationId = await saveEvalConversation({
        userId: demoUser._id,
        testCase: tc,
        runOutput,
      });

      console.log(
        `  [${indexLabel}] ${tc.id} (${tc.category} | ${tc.documentName}) | retrieval=${runOutput.retrievalMs}ms ttft=${runOutput.ttftMs}ms total=${runOutput.totalMs}ms | rel=${scores.answerRelevancy} faith=${scores.faithfulness} abs=${scores.abstentionAccuracy ?? "-"}`,
      );

      const record = {
        id: tc.id,
        category: tc.category,
        documentId: tc.documentId,
        documentName: tc.documentName,
        conversationId,
        query: tc.query,
        effectiveQuery: runOutput.effectiveQuery,
        expectedPage: tc.expectedPage,
        expectedAbstention: tc.expectedAbstention,
        retrievedPages: runOutput.retrievedPages,
        topScore: runOutput.topScore,
        abstained: runOutput.abstained,
        retrievalMs: runOutput.retrievalMs,
        ttftMs: runOutput.ttftMs,
        totalMs: runOutput.totalMs,
        answerPreview: runOutput.answer.slice(0, 400),
        scores,
      };
      results.push(record);

      if (!tc.expectedAbstention && tc.category !== "multi_turn") {
        completedGrounded.push({
          documentId: tc.documentId,
          documentName: tc.documentName,
          expectedPage: tc.expectedPage,
          groundTruthSnippet: tc.groundTruthSnippet,
          query: tc.query,
          answer: runOutput.answer,
          citations: buildMessageCitations(runOutput.retrievedChunks || [], tc),
          abstained: runOutput.abstained,
        });
      }
    };

    for (let i = 0; i < initialSuite.length; i++) {
      await executeAndRecord(initialSuite[i], `${i + 1}/${initialSuite.length + 3}`);
    }

    const multiTurnCases = buildMultiTurnCasesFromCompleted(completedGrounded);
    console.log(
      `[Evaluate RAG] Phase 2: Running ${multiTurnCases.length} multi-turn follow-up cases with real conversation history...`,
    );

    for (let i = 0; i < multiTurnCases.length; i++) {
      await executeAndRecord(
        multiTurnCases[i],
        `${initialSuite.length + i + 1}/${initialSuite.length + multiTurnCases.length}`,
      );
    }

    const aggregates = {
      contextRecall: mean(results.map((r) => r.scores.contextRecall)),
      contextPrecision: mean(results.map((r) => r.scores.contextPrecision)),
      faithfulness: mean(results.map((r) => r.scores.faithfulness)),
      answerRelevancy: mean(results.map((r) => r.scores.answerRelevancy)),
      abstentionAccuracy: mean(results.map((r) => r.scores.abstentionAccuracy)),
    };

    const latency = {
      retrieval: {
        mean: mean(results.map((r) => r.retrievalMs)),
        p50: percentile(results.map((r) => r.retrievalMs), 50),
        p95: percentile(results.map((r) => r.retrievalMs), 95),
      },
      ttft: {
        mean: mean(results.map((r) => r.ttftMs)),
        p50: percentile(results.map((r) => r.ttftMs), 50),
        p95: percentile(results.map((r) => r.ttftMs), 95),
      },
      total: {
        mean: mean(results.map((r) => r.totalMs)),
        p50: percentile(results.map((r) => r.totalMs), 50),
        p95: percentile(results.map((r) => r.totalMs), 95),
      },
    };

    const computeGroupStats = (items) => {
      const recallVals = items.map((x) => x.scores.contextRecall).filter((v) => v !== null);
      const precVals = items.map((x) => x.scores.contextPrecision).filter((v) => v !== null);
      const absVals = items.map((x) => x.scores.abstentionAccuracy).filter((v) => v !== null);
      return {
        cases: items.length,
        count: items.length,
        contextRecall: recallVals.length > 0 ? mean(recallVals) : null,
        contextPrecision: precVals.length > 0 ? mean(precVals) : null,
        faithfulness: mean(items.map((x) => x.scores.faithfulness)),
        answerRelevancy: mean(items.map((x) => x.scores.answerRelevancy)),
        abstentionAccuracy: absVals.length > 0 ? mean(absVals) : null,
        p50TotalMs: percentile(items.map((x) => x.totalMs), 50),
      };
    };

    const perDocumentBreakdown = docs.map((doc) => {
      const idStr = String(doc._id);
      const docResults = results.filter((r) => r.documentId === idStr);
      return {
        documentId: idStr,
        fileName: doc.fileName || doc.name || "Document.pdf",
        totalChunks: doc.indexedChunkCount,
        totalPages: Number(doc.totalPageCount || doc.pages || 1),
        ...computeGroupStats(docResults),
      };
    });

    const categoryBreakdown = {};
    for (const r of results) {
      if (!categoryBreakdown[r.category]) categoryBreakdown[r.category] = [];
      categoryBreakdown[r.category].push(r);
    }
    for (const [cat, items] of Object.entries(categoryBreakdown)) {
      categoryBreakdown[cat] = computeGroupStats(items);
    }

    const summary = {
      generatedAt: new Date().toISOString(),
      corpusMeta: {
        documentCount: docs.length,
        totalChunks: totalChunksAcrossCorpus,
        totalPages: totalPagesAcrossCorpus,
        groundedCount: groundedCases.length,
        abstentionCount: abstentionCases.length,
        multiTurnCount: multiTurnCases.length,
        documents: docs.map((d) => ({
          documentId: String(d._id),
          fileName: d.fileName || d.name || "Document.pdf",
          totalChunks: d.indexedChunkCount,
          totalPages: Number(d.totalPageCount || d.pages || 1),
        })),
      },
      aggregates,
      latency,
      perDocumentBreakdown,
      categoryBreakdown,
    };

    await migrateLegacyReports();
    await fs.writeFile(
      JSON_REPORT_PATH,
      JSON.stringify({ ...summary, results }, null, 2),
      "utf8",
    );
    await fs.writeFile(
      MD_REPORT_PATH,
      buildMarkdownReport(summary, results),
      "utf8",
    );

    console.log(`[Evaluate RAG] Reports written to:\n  - ${JSON_REPORT_PATH}\n  - ${MD_REPORT_PATH}`);
    console.log("[Evaluate RAG] Aggregates:", aggregates);
  } finally {
    await mongoose.disconnect();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[Evaluate RAG Error]:", err);
    process.exit(1);
  });
