import mongoose from "mongoose";
import DocumentChunk from "./documentChunks.model.js";
import { cosineSimilarity } from "../utils/vectorMath.js";

const STOPWORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and",
  "any", "are", "aren't", "as", "at", "be", "because", "been", "before", "being",
  "below", "between", "both", "but", "by", "can", "can't", "cannot", "could",
  "couldn't", "did", "didn't", "do", "does", "doesn't", "doing", "don't", "down",
  "during", "each", "exact", "explain", "few", "for", "from", "further", "had",
  "hadn't", "has", "hasn't", "have", "haven't", "having", "he", "he'd", "he'll",
  "he's", "her", "here", "here's", "hers", "herself", "him", "himself", "his",
  "how", "how's", "i", "i'd", "i'll", "i'm", "i've", "if", "in", "into", "is",
  "isn't", "it", "it's", "its", "itself", "let's", "many", "me", "more", "most",
  "mustn't", "my", "myself", "no", "nor", "not", "of", "off", "on", "once", "only",
  "or", "other", "ought", "our", "ours", "ourselves", "out", "over", "own", "same",
  "shan't", "she", "she'd", "she'll", "she's", "should", "shouldn't", "so", "some",
  "such", "tell", "than", "that", "that's", "the", "their", "theirs", "them",
  "themselves", "then", "there", "there's", "these", "they", "they'd", "they'll",
  "they're", "they've", "this", "those", "through", "to", "too", "under", "until",
  "up", "very", "was", "wasn't", "we", "we'd", "we'll", "we're", "we've", "were",
  "weren't", "what", "what's", "when", "when's", "where", "where's", "which",
  "while", "who", "who's", "whom", "why", "why's", "with", "won't", "would",
  "wouldn't", "you", "you'd", "you'll", "you're", "you've", "your", "yours",
  "yourself", "yourselves"
]);

/**
 * Tokenize query string into keywords and key phrases
 */
function extractQueryTerms(queryText = "") {
  const normalized = queryText.toLowerCase();

  // Extract all word tokens including hyphenated terms (e.g. "dot-product", "multi-head")
  const rawTokens = normalized.match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || [];
  const keywords = rawTokens.filter((token) => token.length > 1 && !STOPWORDS.has(token));

  // Extract multi-word phrase candidates (2-word and 3-word n-grams without stopwords)
  const phrases = [];
  for (let i = 0; i < keywords.length - 1; i++) {
    phrases.push(`${keywords[i]} ${keywords[i + 1]}`);
    if (i < keywords.length - 2) {
      phrases.push(`${keywords[i]} ${keywords[i + 1]} ${keywords[i + 2]}`);
    }
  }

  return {
    keywords: Array.from(new Set(keywords)),
    phrases: Array.from(new Set(phrases)),
    normalized,
  };
}

const METADATA_INTENT_REGEX =
  /\b(author|authors|wrote|written by|title|abstract|published|publication|doi|affiliation|committee|editor|editors|overview|about this (paper|document|pdf))\b/i;

const NUMBERED_HEADER_REGEX =
  /^(?:\d+(?:\.\d+)*\.?|\([a-z0-9]+\)|chapter\s+\d+|section\s+\d+)\s+\S/i;

/**
 * Computes a strong boost when query terms appear in ALL-CAPS or numbered section headers.
 */
function computeHeadingMatchScore(chunkText = "", { keywords, phrases }) {
  if (!chunkText || (!keywords.length && !phrases.length)) return 0;

  const lines = chunkText.split(/\r?\n/);
  let bestLineScore = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.length < 3 || trimmed.length > 120) continue;

    const isAllCaps =
      /[A-Z]{2,}/.test(trimmed) && trimmed === trimmed.toUpperCase();
    const isNumberedHeader = NUMBERED_HEADER_REGEX.test(trimmed);

    if (!isAllCaps && !isNumberedHeader) continue;

    const lowerLine = trimmed.toLowerCase();
    let lineScore = 0;
    let matchedKeywords = 0;

    for (const phrase of phrases) {
      if (lowerLine.includes(phrase)) {
        lineScore += 25.0;
      }
    }

    for (const kw of keywords) {
      if (lowerLine.includes(kw)) {
        matchedKeywords += 1;
        lineScore += 10.0;
      }
    }

    if (matchedKeywords >= 2) {
      lineScore += 15.0;
    }

    if (lineScore > bestLineScore) {
      bestLineScore = lineScore;
    }
  }

  return bestLineScore;
}

/**
 * Score a chunk text against extracted query terms
 */
function computeLexicalScore(chunkText = "", { keywords, phrases }) {
  if (!chunkText) return { score: 0, headingScore: 0 };
  const lowerText = chunkText.toLowerCase();
  let score = 0;

  // 1. Exact phrase matching (high value signal)
  for (const phrase of phrases) {
    if (lowerText.includes(phrase)) {
      score += 6.0;
    }
  }

  // 2. Keyword frequency and length-weighted matching
  for (const kw of keywords) {
    if (lowerText.includes(kw)) {
      // Count frequency
      const occurrences = (lowerText.split(kw).length - 1);
      const weight = Math.min(3, Math.max(1, Math.log2(kw.length + 1)));
      score += Math.min(occurrences, 5) * weight;

      // Special bonus for hyphenated technical terms (e.g., dot-product, multi-head)
      if (kw.includes("-")) {
        score += 3.0;
      }
    }
  }

  // 3. Strong boost for ALL-CAPS or numbered section headers
  const headingScore = computeHeadingMatchScore(chunkText, { keywords, phrases });
  score += headingScore;

  return { score, headingScore };
}

/**
 * Guaranteed Hybrid Search combining Exact In-Memory Cosine Similarity + BM25/Keyword Scoring with RRF
 *
 * @param {Object} params
 * @param {string} params.queryText - Natural language query
 * @param {string|mongoose.Types.ObjectId} params.userId - Authenticated user ID
 * @param {string|mongoose.Types.ObjectId} [params.documentId] - Scoped document ID (optional)
 * @param {Array<string|mongoose.Types.ObjectId>} [params.documentIds] - Scoped document IDs for multi-PDF queries (optional)
 * @param {number[]} params.queryVector - 384-dimensional query embedding vector
 * @param {number} [params.limit=12] - Number of top chunks to return
 * @param {number} [params.topK] - Alias for limit
 * @param {number} [params.minSimilarity=0.35] - Minimum cosine similarity threshold
 * @returns {Promise<Array>} Top fused chunks
 */
export const hybridSearch = async ({
  queryText = "",
  userId,
  documentId,
  documentIds,
  queryVector,
  limit = 12,
  topK,
  minSimilarity = 0.35,
  pageRange = null,
}) => {
  const effectiveLimit = topK || limit || 12;

  if (!userId) {
    throw new Error("userId is required for hybridSearch");
  }

  const userObjId = mongoose.Types.ObjectId.isValid(userId)
    ? new mongoose.Types.ObjectId(userId)
    : userId;

  const rawDocIds =
    Array.isArray(documentIds) && documentIds.length > 0
      ? documentIds
      : documentId
        ? [documentId]
        : [];

  const validDocObjIds = rawDocIds
    .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const baseFilter = { userId: userObjId };
  if (validDocObjIds.length === 1) {
    baseFilter.documentId = validDocObjIds[0];
  } else if (validDocObjIds.length > 1) {
    baseFilter.documentId = { $in: validDocObjIds };
  }

  const hasPageRange =
    pageRange &&
    Number.isFinite(Number(pageRange.start)) &&
    Number(pageRange.start) >= 1;
  if (hasPageRange) {
    const startPage = Number(pageRange.start);
    const endPage = Number.isFinite(Number(pageRange.end))
      ? Math.max(startPage, Number(pageRange.end))
      : startPage;
    baseFilter["metadata.pageNumber"] = { $gte: startPage, $lte: endPage };
  }

  // 1. Fetch relevant chunks from MongoDB
  // For single-document queries or users with < 5,000 chunks, in-memory cosine similarity
  // is lightning fast (< 5ms) and 100% resilient to Atlas vector index config/filter bugs.
  let allChunks = [];
  try {
    allChunks = await DocumentChunk.find(baseFilter)
      .select("_id text fileName metadata documentId embedding")
      .lean();
  } catch (err) {
    console.error(`[HYBRID_SEARCH] Error loading chunks from DB: ${err.message}`);
    return [];
  }

  if (!allChunks || allChunks.length === 0) {
    console.log(`[HYBRID_SEARCH] No chunks found for filter: ${JSON.stringify(baseFilter)}`);
    return [];
  }

  // 2. Exact Semantic Vector Search (Top 25)
  let vectorCandidates = [];
  if (Array.isArray(queryVector) && queryVector.length > 0) {
    const scoredVectorChunks = [];

    for (const chunk of allChunks) {
      if (!chunk.embedding || !Array.isArray(chunk.embedding) || chunk.embedding.length !== queryVector.length) {
        continue;
      }
      try {
        const sim = cosineSimilarity(queryVector, chunk.embedding);
        scoredVectorChunks.push({
          ...chunk,
          vectorScore: sim,
          score: sim,
        });
      } catch (simErr) {
        // Skip malformed vector
      }
    }

    // Sort by cosine similarity descending
    scoredVectorChunks.sort((a, b) => b.vectorScore - a.vectorScore);

    // Apply minSimilarity filter with graceful fallback if no chunks meet strict threshold
    const filtered = scoredVectorChunks.filter((c) => c.vectorScore >= minSimilarity);
    vectorCandidates = (filtered.length >= 3 ? filtered : scoredVectorChunks).slice(0, 25);
  }

  // 3. Stopword-Filtered Lexical / Keyword Search (Top 25)
  const termData = extractQueryTerms(queryText);
  const scoredLexicalChunks = [];

  for (const chunk of allChunks) {
    const { score: lexScore, headingScore } = computeLexicalScore(
      chunk.text,
      termData,
    );
    if (lexScore > 0) {
      scoredLexicalChunks.push({
        ...chunk,
        lexicalScore: lexScore,
        headingScore,
      });
    }
  }

  // Sort by lexical score descending
  scoredLexicalChunks.sort((a, b) => b.lexicalScore - a.lexicalScore);
  const lexicalCandidates = scoredLexicalChunks.slice(0, 25);

  // 4. Reciprocal Rank Fusion (RRF: k = 60)
  const chunkMap = new Map();

  // Add vector rankings
  vectorCandidates.forEach((chunk, index) => {
    const id = chunk._id.toString();
    const rank = index + 1;
    const rrf = 1 / (60 + rank);
    chunkMap.set(id, {
      chunk,
      rrfScore: rrf,
      vectorScore: chunk.vectorScore ?? 0,
      lexicalScore: 0,
      metadataBoosted: false,
    });
  });

  // Add lexical rankings
  lexicalCandidates.forEach((chunk, index) => {
    const id = chunk._id.toString();
    const rank = index + 1;
    const rrf = 1 / (60 + rank);
    const headingBoost =
      chunk.headingScore > 0
        ? Math.min(0.015, chunk.headingScore * 0.0004)
        : 0;
    if (chunkMap.has(id)) {
      const existing = chunkMap.get(id);
      existing.rrfScore += rrf + headingBoost;
      existing.lexicalScore = chunk.lexicalScore;
    } else {
      chunkMap.set(id, {
        chunk,
        rrfScore: rrf + headingBoost,
        vectorScore: 0,
        lexicalScore: chunk.lexicalScore,
        metadataBoosted: false,
      });
    }
  });

  // 4b. Page-1 / Front-Matter Metadata Boost (authors, title, abstract, overview)
  if (validDocObjIds.length > 0 && METADATA_INTENT_REGEX.test(queryText)) {
    try {
      let metaChunks = await DocumentChunk.find({
        ...baseFilter,
        "metadata.pageNumber": 1,
      })
        .select("_id text fileName metadata documentId")
        .lean();

      if (metaChunks.length < 2) {
        const page2Chunks = await DocumentChunk.find({
          ...baseFilter,
          "metadata.pageNumber": 2,
        })
          .select("_id text fileName metadata documentId")
          .lean();
        metaChunks = [...metaChunks, ...page2Chunks];
      }

      const METADATA_RRF_BOOST = 0.05;
      metaChunks.forEach((chunk, idx) => {
        const id = chunk._id.toString();
        const page = Number(chunk.metadata?.pageNumber || 1);
        const boost = page === 1 ? METADATA_RRF_BOOST - idx * 0.001 : METADATA_RRF_BOOST * 0.6 - idx * 0.001;
        if (chunkMap.has(id)) {
          const existing = chunkMap.get(id);
          existing.rrfScore += Math.max(0.01, boost);
          existing.metadataBoosted = true;
        } else {
          chunkMap.set(id, {
            chunk,
            rrfScore: Math.max(0.01, boost),
            vectorScore: 0,
            lexicalScore: 0,
            metadataBoosted: true,
          });
        }
      });
    } catch (metaErr) {
      console.warn(`[HYBRID_SEARCH] Metadata page-1 boost failed: ${metaErr.message}`);
    }
  }

  // 5. Build Final Sorted Results
  let fusedResults = Array.from(chunkMap.values())
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .map((entry) => {
      // Ensure embedding array is omitted from downstream chat context to save memory/tokens
      const { embedding, ...cleanChunk } = entry.chunk;
      const baseScore =
        entry.vectorScore > 0
          ? Number(entry.vectorScore.toFixed(4))
          : Number(Math.min(0.99, entry.rrfScore * 60).toFixed(4));
      const score =
        entry.metadataBoosted || hasPageRange
          ? Number(Math.max(baseScore, 0.85).toFixed(4))
          : baseScore;

      return {
        ...cleanChunk,
        rrfScore: Number(entry.rrfScore.toFixed(6)),
        score,
      };
    });

  // If pageRange is scoped and RRF yielded fewer than limit chunks, fill directly from the page range
  if (hasPageRange && fusedResults.length < effectiveLimit) {
    const seenIds = new Set(fusedResults.map((c) => c._id.toString()));
    for (const chunk of allChunks) {
      if (fusedResults.length >= effectiveLimit) break;
      if (seenIds.has(chunk._id.toString())) continue;
      const { embedding, ...cleanChunk } = chunk;
      fusedResults.push({
        ...cleanChunk,
        rrfScore: 0.015,
        score: 0.85,
      });
    }
  }

  const finalTop = fusedResults.slice(0, effectiveLimit);

  // 6. Mandatory Top 5 Logging
  const top5 = finalTop.slice(0, 5);
  console.log(
    "[HYBRID_SEARCH_TOP5]",
    top5.map((c) => ({
      page: c.metadata?.pageNumber,
      score: c.score,
      rrfScore: c.rrfScore,
      textSnippet: (c.text || "").replace(/\s+/g, " ").slice(0, 70),
    }))
  );

  return finalTop;
};

// Backward-compatible alias for existing callers
export const retrieveRelevantChunks = hybridSearch;
export default hybridSearch;
