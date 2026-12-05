import mongoose from "mongoose";
import Document from "./documents.model.js";
import DocumentChunk from "./documentChunks.model.js";
import groq from "../utils/groq.js";
import { createResilientGroqCompletion } from "../utils/resilientGroq.js";
import { cleanExtractedText } from "../utils/textCleaner.js";

const NUMBERED_HEADING_RE =
  /^(?:(?:\d+(?:\.\d+)*\.?|[IVXLC]+\.)\s+[A-Z][^\n]{2,80}|(?:Chapter|Section|Part|Appendix)\s+[A-Z0-9]+[:.\s-]*[^\n]{0,70})$/;

function makeExcerpt(text = "", maxLen = 220) {
  const cleaned = cleanExtractedText(String(text || ""))
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function firstMeaningfulSentence(text = "", maxLen = 140) {
  const cleaned = cleanExtractedText(String(text || ""))
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Core concepts and technical details";
  const sentences = cleaned.match(/[^.!?]+[.!?]+/g) || [cleaned];
  const chosen = sentences.find((s) => s.trim().length >= 25) || sentences[0];
  return makeExcerpt(chosen, maxLen).replace(/…$/, "");
}

function detectHeading(chunk) {
  if (chunk.sectionHeading && String(chunk.sectionHeading).trim()) {
    return String(chunk.sectionHeading).trim();
  }
  if (Array.isArray(chunk.headingPath) && chunk.headingPath[0]) {
    return String(chunk.headingPath[0]).trim();
  }
  const lines = String(chunk.text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && l.length <= 85);

  for (const line of lines.slice(0, 4)) {
    if (NUMBERED_HEADING_RE.test(line)) {
      return line.replace(/\s+/g, " ").trim();
    }
    const isAllCaps =
      /[A-Z]{3,}/.test(line) &&
      line === line.toUpperCase() &&
      !/^\d+$/.test(line) &&
      line.split(/\s+/).length <= 8;
    if (isAllCaps) {
      return line.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
  }
  return null;
}

function sanitizeLabel(label = "", fallbackText = "") {
  const cleaned = String(label || "")
    .replace(/^pages?\s+\d+(?:\s*[-–]\s*\d+)?[:.\s-]*/i, "")
    .trim();
  if (!cleaned || /^pages?\s+\d+$/i.test(cleaned)) {
    return firstMeaningfulSentence(fallbackText, 64);
  }
  return cleaned;
}

function buildSampledWindows(chunks = [], totalPages = 1, maxWindows = 18) {
  if (chunks.length === 0) return [];
  const targetCount = Math.min(maxWindows, Math.max(5, chunks.length));
  const step = Math.max(1, Math.floor(chunks.length / targetCount));
  const windows = [];

  for (let i = 0; i < chunks.length && windows.length < targetCount; i += step) {
    const c = chunks[i];
    const next = chunks[Math.min(chunks.length - 1, i + step - 1)];
    windows.push({
      pageStart: c.page,
      pageEnd: Math.max(c.page, next.page),
      heading: c.detectedHeading || null,
      excerpt: makeExcerpt(c.text, 280),
    });
  }
  if (windows.length > 0) {
    windows[0].pageStart = 1;
    windows[windows.length - 1].pageEnd = totalPages;
  }
  return windows;
}

function buildDeterministicFallbackTree(fileName, totalPages, chunks = []) {
  const headingBuckets = [];
  for (const c of chunks) {
    const h = c.detectedHeading;
    if (h) {
      const last = headingBuckets[headingBuckets.length - 1];
      if (last && last.title.toLowerCase() === h.toLowerCase()) {
        last.chunks.push(c);
      } else {
        headingBuckets.push({ title: h, chunks: [c] });
      }
    } else if (headingBuckets.length > 0) {
      headingBuckets[headingBuckets.length - 1].chunks.push(c);
    } else {
      headingBuckets.push({
        title: firstMeaningfulSentence(c.text, 60),
        chunks: [c],
      });
    }
  }

  let groups = headingBuckets;
  if (groups.length < 5 || groups.length > 9) {
    const targetTopics = Math.min(9, Math.max(5, Math.min(chunks.length, 7)));
    const groupSize = Math.max(1, Math.ceil(chunks.length / targetTopics));
    groups = [];
    for (let i = 0; i < chunks.length; i += groupSize) {
      const slice = chunks.slice(i, i + groupSize);
      const heading =
        slice.find((c) => c.detectedHeading)?.detectedHeading ||
        firstMeaningfulSentence(slice[0]?.text || "", 60);
      groups.push({ title: sanitizeLabel(heading, slice[0]?.text), chunks: slice });
    }
  }

  const topics = groups.slice(0, 9).map((grp, idx) => {
    const pageStart = grp.chunks.reduce((m, c) => Math.min(m, c.page), Infinity);
    const pageEnd = grp.chunks.reduce((m, c) => Math.max(m, c.page), 1);
    const mid = grp.chunks[Math.floor(grp.chunks.length / 2)] || grp.chunks[0];

    const subSize = Math.max(1, Math.ceil(grp.chunks.length / 2));
    const subtopics = [];
    for (let j = 0; j < grp.chunks.length && subtopics.length < 3; j += subSize) {
      const subSlice = grp.chunks.slice(j, j + subSize);
      const subStart = subSlice[0].page;
      const subEnd = subSlice[subSlice.length - 1].page;
      const subTitle = sanitizeLabel(
        subSlice.find((c) => c.detectedHeading)?.detectedHeading || "",
        subSlice[0].text,
      );
      subtopics.push({
        id: `topic-${idx + 1}-sub-${subtopics.length + 1}`,
        title: subTitle,
        summary: makeExcerpt(subSlice[0].text, 160),
        pageStart: subStart,
        pageEnd: subEnd,
      });
    }

    return {
      id: `topic-${idx + 1}`,
      title: sanitizeLabel(grp.title, grp.chunks[0]?.text),
      summary: `${firstMeaningfulSentence(grp.chunks[0]?.text || "", 150)} ${firstMeaningfulSentence(mid?.text || "", 150)}`.trim(),
      pageStart: pageStart === Infinity ? 1 : pageStart,
      pageEnd,
      subtopics,
    };
  });

  return {
    root: {
      id: "root",
      title: fileName,
      summary: `${fileName} spans ${totalPages} pages covering ${topics
        .slice(0, 3)
        .map((t) => t.title)
        .join(", ")}.`,
      pageStart: 1,
      pageEnd: totalPages,
    },
    topics,
  };
}

function normalizeLlmTree(parsed, fileName, totalPages, fallbackTree) {
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.topics) || parsed.topics.length === 0) {
    return fallbackTree;
  }

  const rootTitle = String(parsed.root?.title || fileName).trim() || fileName;
  const rootSummary =
    String(parsed.root?.summary || fallbackTree.root.summary).trim();

  const topics = parsed.topics.slice(0, 9).map((t, idx) => {
    const pStart = Math.max(1, Math.min(totalPages, Number(t.pageStart) || 1));
    const pEnd = Math.max(pStart, Math.min(totalPages, Number(t.pageEnd) || pStart));
    const rawSubs = Array.isArray(t.subtopics) ? t.subtopics : [];
    const subtopics = rawSubs.slice(0, 5).map((st, sIdx) => {
      const spStart = Math.max(pStart, Math.min(pEnd, Number(st.pageStart) || pStart));
      const spEnd = Math.max(spStart, Math.min(pEnd, Number(st.pageEnd) || spStart));
      return {
        id: String(st.id || `topic-${idx + 1}-sub-${sIdx + 1}`),
        title: sanitizeLabel(st.title, st.summary),
        summary: String(st.summary || "").trim() || "Key details covered in this subsection.",
        pageStart: spStart,
        pageEnd: spEnd,
      };
    });

    return {
      id: String(t.id || `topic-${idx + 1}`),
      title: sanitizeLabel(t.title, t.summary),
      summary: String(t.summary || "").trim() || "Thematic section overview.",
      pageStart: pStart,
      pageEnd: pEnd,
      subtopics,
    };
  });

  return {
    root: {
      id: "root",
      title: rootTitle,
      summary: rootSummary,
      pageStart: 1,
      pageEnd: totalPages,
    },
    topics,
  };
}

/**
 * Builds and caches a semantic Topic -> Subtopic -> Summary hierarchy on Document.topicTree.
 */
export async function buildDocumentTree(
  documentId,
  userId,
  { forceRefresh = false } = {},
) {
  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    const err = new Error("Invalid document ID.");
    err.statusCode = 400;
    throw err;
  }

  const doc = await Document.findOne({ _id: documentId, userId }).lean();
  if (!doc) {
    const err = new Error("Document not found or access denied.");
    err.statusCode = 404;
    throw err;
  }

  const fileName = doc.fileName || doc.name || "Document.pdf";
  const totalPages = Number(doc.totalPageCount || doc.pages || 1);
  const cachedChunksCount = Number(doc.chunkCount || doc.totalChunks || 0);

  if (doc.topicTree && doc.topicTree.root && Array.isArray(doc.topicTree.topics) && !forceRefresh) {
    return {
      documentId: String(doc._id),
      fileName,
      totalPages,
      totalChunks: cachedChunksCount,
      cached: true,
      root: doc.topicTree.root,
      topics: doc.topicTree.topics,
    };
  }

  const rawChunks = await DocumentChunk.find({ documentId: doc._id })
    .sort({ "metadata.pageNumber": 1, chunkIndex: 1, _id: 1 })
    .select("_id text metadata page chunkIndex sectionHeading headingPath")
    .lean();

  const chunks = rawChunks.map((c, idx) => ({
    id: String(c._id),
    page: Number(c.metadata?.pageNumber || c.page || 1),
    chunkIndex: c.chunkIndex ?? idx,
    text: String(c.text || ""),
    detectedHeading: detectHeading(c),
  }));

  const maxChunkPage = chunks.reduce((m, c) => Math.max(m, c.page), 1);
  const resolvedTotalPages = Math.max(totalPages, maxChunkPage);
  const totalChunks = chunks.length;

  const fallbackTree = buildDeterministicFallbackTree(
    fileName,
    resolvedTotalPages,
    chunks,
  );

  let finalTree = fallbackTree;

  if (process.env.GROQ_API_KEY && chunks.length > 0) {
    const windows = buildSampledWindows(chunks, resolvedTotalPages, 18);
    const windowText = windows
      .map(
        (w, i) =>
          `[Window ${i + 1} | Pages ${w.pageStart}-${w.pageEnd}${w.heading ? ` | Heading: ${w.heading}` : ""}]\n${w.excerpt}`,
      )
      .join("\n\n");

    const prompt = `Analyze the sampled sections from "${fileName}" (${resolvedTotalPages} pages) and build a clean semantic Topic -> Subtopic -> Summary hierarchy covering the entire document.

Rules:
- NEVER use generic labels like "Page 50" or "Pages 1-5" as titles. Every title must be a meaningful thematic topic name.
- Extract 5 to 9 major topics covering pages 1 to ${resolvedTotalPages}, each with 1 to 3 subtopics.
- Keep root.summary to 2 sentences, each topic.summary to 2-3 sentences, and each subtopic.summary to 1-2 sentences.

Return ONLY valid JSON matching this exact schema:
{
  "root": {
    "id": "root",
    "title": "${fileName}",
    "summary": "2-sentence executive overview",
    "pageStart": 1,
    "pageEnd": ${resolvedTotalPages}
  },
  "topics": [
    {
      "id": "topic-1",
      "title": "Thematic Section Title",
      "summary": "2-3 sentence concise explanation",
      "pageStart": 1,
      "pageEnd": 5,
      "subtopics": [
        {
          "id": "topic-1-sub-1",
          "title": "Specific Subtopic Title",
          "summary": "1-2 sentence detail",
          "pageStart": 1,
          "pageEnd": 3
        }
      ]
    }
  ]
}

Sampled Document Windows:
${windowText}`;

    try {
      const completion = await createResilientGroqCompletion(groq, {
        model: "openai/gpt-oss-20b",
        temperature: 0.2,
        max_tokens: 2200,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      });
      const raw = completion?.choices?.[0]?.message?.content || "";
      const parsed = JSON.parse(raw);
      finalTree = normalizeLlmTree(parsed, fileName, resolvedTotalPages, fallbackTree);
    } catch (err) {
      console.warn(
        `[DocumentTreeBuilder] Groq semantic tree fallback triggered for ${doc._id}: ${err.message}`,
      );
      finalTree = fallbackTree;
    }
  }

  await Document.updateOne(
    { _id: doc._id },
    { $set: { topicTree: finalTree } },
  );

  return {
    documentId: String(doc._id),
    fileName,
    totalPages: resolvedTotalPages,
    totalChunks,
    cached: false,
    root: finalTree.root,
    topics: finalTree.topics,
  };
}

export default buildDocumentTree;
