import { createRequire } from "module";
import fs from "fs/promises";
import path from "path";
import { Readable } from "stream";
import mongoose from "mongoose";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { GoogleGenerativeAI } from "@google/generative-ai";

import Document from "./documents.model.js";
import DocumentChunk from "./documentChunks.model.js";
import User, { getUserQuotaStatus } from "../auth/auth.model.js";
import cloudinary from "../utils/cloudinary.js";
import { scoreAndSortChunks } from "../utils/vectorMath.js";
import { logger } from "../utils/logger.js";
import { getLocalEmbedding, getLocalEmbeddingsBatch } from "../utils/localEmbedding.js";
import { renderPdfPageToJpeg } from "../utils/pdfPageRenderer.js";
import { cleanExtractedText } from "../utils/textCleaner.js";
import groq from "../utils/groq.js";
import { createResilientGroqCompletion } from "../utils/resilientGroq.js";

const require = createRequire(import.meta.url);
const pdfBase = require("pdf-parse");
const pdf = typeof pdfBase === "function" ? pdfBase : pdfBase.default || pdfBase;

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const SUGGESTIONS_TIMEOUT_MS = 15000;
const SUGGESTIONS_EXCERPT_CHAR_LIMIT = 2500;

const withTimeout = (promise, ms) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Operation timed out after ${ms}ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
};

const GENERIC_QUESTION_PATTERNS = [
  /^what is this (document|pdf|paper|file) about\??$/i,
  /^can you summarize (this|the) (document|pdf|paper|file)\??$/i,
  /^what are the main (points|topics|takeaways)\??$/i,
  /^summarize (this|the) (document|pdf)\.?$/i,
];

const normalizeQuestion = (raw) => {
  if (typeof raw !== "string") return "";
  let q = cleanExtractedText(raw.normalize("NFKC"))
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!q || q.length < 12) return "";
  if (!q.endsWith("?")) q += "?";
  if (GENERIC_QUESTION_PATTERNS.some((re) => re.test(q))) return "";
  return q;
};

/**
 * Deterministic fallback that extracts section headings or key phrases from chunks
 * to build 4 clean, document-grounded questions when LLM generation fails or times out.
 */
const deriveFallbackQuestions = (chunks = [], docTitle = "this document") => {
  const cleanTitle = String(docTitle || "this document")
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .trim() || "this document";

  const candidateTopics = [];
  const seen = new Set();

  const addTopic = (raw) => {
    const cleaned = String(raw || "")
      .replace(/^\s*(?:\d+(?:\.\d+)*[.)]?\s+|[-*•]\s+)/, "")
      .replace(/[:;.,!?]+$/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned.length < 4 || cleaned.length > 75) return;
    if (/^(page \d+|table of contents|references|bibliography|appendix|copyright|abstract)$/i.test(cleaned)) {
      return;
    }
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      candidateTopics.push(cleaned);
    }
  };

  for (const chunk of chunks) {
    const text = typeof chunk === "string" ? chunk : chunk?.text || "";
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    for (const line of lines) {
      // Heading-like lines: 2-9 words, no terminal period, starts with capital or number
      const words = line.split(/\s+/);
      if (
        words.length >= 2 &&
        words.length <= 9 &&
        !/[.!?]$/.test(line) &&
        /^(\d+[\d.]*\s+)?[A-Z]/.test(line)
      ) {
        addTopic(line);
      }
      if (candidateTopics.length >= 6) break;
    }

    // Also mine capitalized multi-word key phrases if headings are sparse
    if (candidateTopics.length < 4) {
      const phraseMatches = text.match(/\b[A-Z][a-zA-Z0-9-]+(?:\s+[A-Z][a-zA-Z0-9-]+){1,4}\b/g) || [];
      for (const phrase of phraseMatches) {
        addTopic(phrase);
        if (candidateTopics.length >= 6) break;
      }
    }
    if (candidateTopics.length >= 6) break;
  }

  const templates = [
    (t) => `How does the document define or explain ${t}?`,
    (t) => `What key findings, methods, or criteria are presented for ${t}?`,
    (t) => `What specific details or evidence support the discussion of ${t}?`,
    (t) => `How does ${t} relate to the core conclusions in ${cleanTitle}?`,
  ];

  const questions = [];
  for (let i = 0; i < 4; i++) {
    const topic = candidateTopics[i];
    if (topic) {
      questions.push(templates[i](topic));
    }
  }

  const genericFallbacks = [
    `What specific methodology, framework, or approach is detailed in ${cleanTitle}?`,
    `What key metrics, constraints, or requirements are highlighted in ${cleanTitle}?`,
    `What primary arguments or technical mechanisms are established in ${cleanTitle}?`,
    `What conclusions or practical implications can be drawn from ${cleanTitle}?`,
  ];

  for (const fb of genericFallbacks) {
    if (questions.length >= 4) break;
    if (!questions.includes(fb)) {
      questions.push(fb);
    }
  }

  return questions
    .slice(0, 4)
    .map((q) => cleanExtractedText(String(q).normalize("NFKC")));
};

/**
 * Generates 4-5 concise, study/research-focused questions strictly answerable from
 * the provided representative document chunks, with a 15s timeout and safe fallback.
 */
const generateSuggestedQuestionsForChunks = async (chunks = [], docTitle = "document.pdf") => {
  const representativeChunks = chunks.slice(0, 6);
  if (representativeChunks.length === 0) {
    return deriveFallbackQuestions([], docTitle);
  }

  const combinedExcerpt = representativeChunks
    .map((c, idx) => {
      const text = cleanExtractedText(typeof c === "string" ? c : c?.text || "");
      const page = c?.metadata?.pageNumber || c?.pageNumber;
      const prefix = page ? `[Excerpt ${idx + 1}, p.${page}]` : `[Excerpt ${idx + 1}]`;
      return `${prefix}\n${text.trim()}`;
    })
    .filter(Boolean)
    .join("\n\n")
    .slice(0, SUGGESTIONS_EXCERPT_CHAR_LIMIT);

  if (!combinedExcerpt.trim()) {
    return deriveFallbackQuestions(representativeChunks, docTitle);
  }

  const prompt = `You are a research and study assistant. Based ONLY on the document excerpts below from "${String(docTitle || "document").replace(/"/g, "'")}", generate 4 to 5 concise, specific, high-value study or research questions that are strictly answerable from these excerpts.

Rules:
- Every question MUST reference concrete concepts, terms, methods, findings, or claims present in the excerpts.
- Do NOT include generic filler questions like "What is this document about?" or "Can you summarize this?".
- Keep each question concise (under 140 characters) and end with a question mark.
- Return ONLY valid JSON in this exact shape: {"questions": ["Question 1?", "Question 2?", "Question 3?", "Question 4?"]}

Document Excerpts:
${combinedExcerpt}`;

  try {
    const completion = await withTimeout(
      createResilientGroqCompletion(groq, {
        messages: [{ role: "user", content: prompt }],
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        response_format: { type: "json_object" },
        temperature: 0.3,
        max_tokens: 450,
      }),
      SUGGESTIONS_TIMEOUT_MS,
    );

    const rawContent = completion?.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error("Empty response from Groq suggestion generator.");
    }

    let parsed;
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      // Fallback: parse line-separated output if JSON mode returned plain lines
      parsed = { questions: rawContent.split(/\r?\n/) };
    }

    const rawList = Array.isArray(parsed?.questions)
      ? parsed.questions
      : Array.isArray(parsed)
        ? parsed
        : Object.values(parsed || {}).find((v) => Array.isArray(v)) || [];

    const deduped = [];
    const seen = new Set();
    for (const item of rawList) {
      const q = normalizeQuestion(item);
      if (!q) continue;
      const key = q.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(q);
      }
      if (deduped.length >= 5) break;
    }

    if (deduped.length >= 4) {
      return deduped;
    }

    // Top up with deterministic fallback questions if LLM returned fewer than 4
    const fallbacks = deriveFallbackQuestions(representativeChunks, docTitle);
    for (const fb of fallbacks) {
      if (deduped.length >= 4) break;
      const key = fb.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(fb);
      }
    }
    return deduped.slice(0, 5);
  } catch (err) {
    logger.warn("suggested_questions_llm_fallback", {
      docTitle,
      error: err?.message || "Unknown error",
    });
    return deriveFallbackQuestions(representativeChunks, docTitle);
  }
};

const isRetryableCloudinaryError = (error) => {
  const status = Number(error?.http_code || error?.status || error?.statusCode || 0);
  const code = String(error?.code || "").toUpperCase();
  const msg = String(error?.message || "").toLowerCase();

  return (
    status === 499 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    code === "ETIMEDOUT" ||
    code === "ECONNRESET" ||
    code === "ECONNREFUSED" ||
    code === "EAI_AGAIN" ||
    msg.includes("request timeout") ||
    msg.includes("timeout")
  );
};

const uploadStreamOnce = (fileBuffer, options = {}) =>
  new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "nexusnode_documents",
        resource_type: "raw",
        use_filename: true,
        unique_filename: true,
        timeout: 120000,
        chunk_size: 6000000,
        ...options,
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      },
    );
    uploadStream.end(fileBuffer);
  });

export const uploadToCloudinaryWithRetry = async (
  fileBuffer,
  options = {},
  maxRetries = 3,
) => {
  const retryDelaysMs = [1500, 3000, 6000];
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await uploadStreamOnce(fileBuffer, options);
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isRetryableCloudinaryError(error)) {
        const delayMs = retryDelaysMs[attempt] ?? 1500 * Math.pow(2, attempt);
        logger.warn("cloudinary_upload_retry", {
          attempt: attempt + 1,
          maxRetries,
          delayMs,
          error: error?.message || "Cloudinary upload error",
        });
        await sleep(delayMs);
        continue;
      }
      throw error;
    }
  }

  throw lastError;
};

/**
 * Extracts text from a PDF buffer for a specified range of pages.
 * @param {Buffer} pdfBuffer
 * @param {number} startPage
 * @param {number} endPage
 * @returns {Promise<{ fullText: string, pages: Array<{pageNumber: number, text: string}>, totalPages: number }>}
 */
export const extractPdfPages = async (pdfBuffer, startPage = 1, endPage = Infinity) => {
  let totalDocPages = 0;
  const pageTexts = [];

  const pagerender = function (pageData) {
    const pageNum = pageData.pageNumber || (pageData.pageIndex !== undefined ? pageData.pageIndex + 1 : 1);
    if (pageNum > totalDocPages) {
      totalDocPages = pageNum;
    }

    if (pageNum >= startPage && pageNum <= endPage) {
      return pageData.getTextContent({ normalizeWhitespace: true }).then(function (textContent) {
        let lastY;
        let lastEndX = 0;
        let text = "";

        for (const item of textContent.items) {
          const str = typeof item.str === "string" ? item.str : "";
          const x = item.transform?.[4] ?? 0;
          const y = item.transform?.[5] ?? 0;
          const fontSize =
            Math.hypot(item.transform?.[0] || 0, item.transform?.[1] || 0) ||
            Math.abs(item.transform?.[3] || 0) ||
            item.height ||
            10;
          const width = typeof item.width === "number" ? item.width : 0;

          if (!str && !item.hasEOL) {
            continue;
          }

          const isSameLine =
            lastY !== undefined &&
            Math.abs(y - lastY) <= Math.max(1.5, fontSize * 0.35);

          if (isSameLine) {
            const dx = x - lastEndX;
            if (
              dx > 0.30 * fontSize &&
              text.length > 0 &&
              !/\s$/.test(text) &&
              !/^\s/.test(str)
            ) {
              text += " ";
            }
            text += str;
          } else {
            if (lastY !== undefined && text.length > 0 && !text.endsWith("\n")) {
              text += "\n";
            }
            text += str;
          }

          if (item.hasEOL && !text.endsWith("\n")) {
            text += "\n";
          }

          if (str.length > 0 || width > 0) {
            lastY = y;
            lastEndX = x + width;
          }
        }
        const cleanedText = cleanExtractedText(text);
        pageTexts.push({ pageNumber: pageNum, text: cleanedText });
        return cleanedText;
      });
    }
    return Promise.resolve("");
  };

  const parsed = await pdf(pdfBuffer, { pagerender });
  const totalPages = parsed.numpages || totalDocPages || 1;

  // Sort collected pages in ascending order
  pageTexts.sort((a, b) => a.pageNumber - b.pageNumber);

  return {
    fullText: pageTexts.map((p) => p.text).filter(Boolean).join("\n\n"),
    pages: pageTexts,
    totalPages,
  };
};

export async function getEmbedding(text) {
  try {
    return await getLocalEmbedding(text);
  } catch (error) {
    logger.error("rag_embedding_failed", { error: error.message });
    throw new Error("Failed to generate embedding.");
  }
}

const isValidPdfMagicBytes = (buf) =>
  Buffer.isBuffer(buf) && buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";

const sanitizeFileName = (name = "document.pdf") => {
  const base = path.basename(String(name || "document.pdf")).replace(/[\x00-\x1f\x7f]/g, "");
  return base.slice(0, 200) || "document.pdf";
};

const LOCAL_PDF_DIR = path.resolve(process.cwd(), "uploads", "pdfs");

const getLocalPdfPath = (docId) => path.join(LOCAL_PDF_DIR, `${String(docId)}.pdf`);

const saveLocalFallbackPdf = async (docId, buffer) => {
  await fs.mkdir(LOCAL_PDF_DIR, { recursive: true });
  const targetPath = getLocalPdfPath(docId);
  await fs.writeFile(targetPath, buffer);
  return `/local-pdf/${String(docId)}.pdf`;
};

const deleteLocalFallbackPdf = async (docId) => {
  try {
    await fs.unlink(getLocalPdfPath(docId));
  } catch (err) {
    if (err?.code !== "ENOENT") {
      logger.warn("local_pdf_unlink_failed", {
        documentId: String(docId),
        error: err?.message,
      });
    }
  }
};

const loadDocumentPdfBuffer = async (document) => {
  const cacheKey = String(document._id);
  const cached = getCachedPdfBuffer(cacheKey);
  if (cached) {
    return { pdfBuffer: cached };
  }

  // Local disk fallback path (when Cloudinary was unreachable during upload)
  if (typeof document.pdfUrl === "string" && document.pdfUrl.startsWith("/local-pdf/")) {
    try {
      const diskBuffer = await fs.readFile(getLocalPdfPath(document._id));
      if (!isValidPdfMagicBytes(diskBuffer)) {
        return { errorStatus: 502, errorMessage: "Local PDF storage is corrupted." };
      }
      setCachedPdfBuffer(cacheKey, diskBuffer);
      return { pdfBuffer: diskBuffer };
    } catch (readErr) {
      if (readErr?.code !== "ENOENT") {
        logger.error("local_pdf_read_failed", {
          documentId: cacheKey,
          error: readErr.message,
        });
      }
      return { errorStatus: 404, errorMessage: "Local PDF file not found on disk." };
    }
  }

  let publicId = document.cloudinaryPublicId || document.publicId;
  if (!publicId && document.pdfUrl) {
    const match = document.pdfUrl.match(/\/upload\/(?:v\d+\/)?([^\?]+)/);
    if (match && match[1]) {
      publicId = decodeURIComponent(match[1]);
    }
  }

  let downloadUrl = null;
  if (publicId) {
    downloadUrl = cloudinary.utils.private_download_url(publicId, "pdf", {
      resource_type: "raw",
      type: "upload",
      attachment: false,
      expires_at: Math.floor(Date.now() / 1000) + 7200,
    });
  } else if (document.pdfUrl) {
    downloadUrl = document.pdfUrl;
  }

  if (!downloadUrl) {
    return { errorStatus: 400, errorMessage: "No PDF asset URL available for document." };
  }

  const upstreamResponse = await fetch(downloadUrl, {
    redirect: "follow",
    signal: AbortSignal.timeout(30000),
  });
  if (!upstreamResponse.ok) {
    return {
      errorStatus: upstreamResponse.status >= 400 ? upstreamResponse.status : 502,
      errorMessage: "Failed to fetch asset from upstream storage.",
    };
  }

  const arrayBuffer = await upstreamResponse.arrayBuffer();
  const pdfBuffer = Buffer.from(arrayBuffer);

  if (!isValidPdfMagicBytes(pdfBuffer)) {
    return { errorStatus: 502, errorMessage: "Storage provider did not return valid PDF data." };
  }

  setCachedPdfBuffer(cacheKey, pdfBuffer);
  return { pdfBuffer };
};

const processDocumentInBackground = async ({
  parentDocId,
  userId,
  workspaceId,
  fileBuffer,
  safeFileName,
}) => {
  let uploadedPublicId = null;

  try {
    // 1. Upload to Cloudinary FIRST (before CPU-bound ONNX embeddings) with 120s timeout + 3x retry.
    //    If all Cloudinary retries fail, fall back to local disk storage so pdfUrl is never empty.
    let resolvedPdfUrl = "";
    try {
      const cloudinaryResult = await uploadToCloudinaryWithRetry(fileBuffer, {}, 3);
      uploadedPublicId = cloudinaryResult.public_id;
      resolvedPdfUrl = cloudinaryResult.secure_url;
    } catch (cloudinaryErr) {
      logger.warn("cloudinary_upload_fallback_to_local", {
        documentId: String(parentDocId),
        error: cloudinaryErr?.message || "Cloudinary upload failed after retries",
      });
      resolvedPdfUrl = await saveLocalFallbackPdf(parentDocId, fileBuffer);
    }

    await Document.findByIdAndUpdate(parentDocId, {
      $set: {
        pdfUrl: resolvedPdfUrl,
        cloudinaryPublicId: uploadedPublicId,
        publicId: uploadedPublicId,
      },
    });

    // Seed LRU buffer cache immediately so preview/streaming is instant
    setCachedPdfBuffer(String(parentDocId), fileBuffer);

    // 2. Extract text page-by-page across the full PDF
    let parsedData;
    try {
      parsedData = await extractPdfPages(fileBuffer, 1, Infinity);
    } catch (parseError) {
      throw new Error("Failed to parse PDF. The file may be corrupted or invalid.");
    }

    const totalPages = parsedData.totalPages || 1;
    const isLargePdf = totalPages > 30;
    const targetTier = isLargePdf ? "25%" : "complete";
    const targetProgress = isLargePdf ? 25 : 100;
    const indexedPages = isLargePdf ? Math.ceil(totalPages * 0.25) : totalPages;

    const targetPages = isLargePdf
      ? parsedData.pages.filter((p) => (p.pageNumber || 1) <= indexedPages)
      : parsedData.pages;

    const textToIndex = parsedData.fullText;
    if (!textToIndex || textToIndex.trim().length === 0) {
      throw new Error("Failed to extract readable text from the document pages.");
    }

    // 3. Chunking: RecursiveCharacterTextSplitter with chunkSize: 800, chunkOverlap: 120
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 800,
      chunkOverlap: 120,
      separators: ["\n\n", "\n", ". ", "? ", "! ", " ", ""],
    });

    const chunkDescriptors = [];
    for (const pageItem of targetPages) {
      const cleanedPageText = cleanExtractedText(pageItem.text);
      if (!cleanedPageText || !cleanedPageText.trim()) continue;
      const pageChunks = await splitter.splitText(cleanedPageText);
      for (const chunkText of pageChunks) {
        const cleanedChunk = cleanExtractedText(chunkText);
        if (!cleanedChunk || !cleanedChunk.trim()) continue;
        chunkDescriptors.push({
          pageNumber: pageItem.pageNumber || 1,
          text: cleanedChunk,
        });
      }
    }

    if (chunkDescriptors.length === 0) {
      throw new Error("No text chunks could be generated from the PDF text.");
    }

    const totalChunks = chunkDescriptors.length;
    await Document.findByIdAndUpdate(parentDocId, {
      $set: {
        totalChunks,
        embeddedChunks: 0,
      },
    });

    // 4. Batched ONNX vectorization yielding to event loop between mini-batches
    const chunkTexts = chunkDescriptors.map((c) => c.text);
    const embeddings = await getLocalEmbeddingsBatch(chunkTexts, 16, async (embeddedCount) => {
      await Document.findByIdAndUpdate(parentDocId, {
        $set: {
          embeddedChunks: embeddedCount,
          indexingProgress: Math.min(99, Math.round((embeddedCount / totalChunks) * targetProgress)),
        },
      });
    });

    const docsToSave = chunkDescriptors.map((desc, i) => ({
      documentId: parentDocId,
      userId,
      workspace_id: workspaceId,
      fileName: safeFileName,
      text: desc.text,
      embedding: embeddings[i],
      metadata: {
        pageNumber: desc.pageNumber,
      },
    }));

    // 5. Bulk-insert DocumentChunk records in batches of 150 with unordered writes
    for (let i = 0; i < docsToSave.length; i += 150) {
      await DocumentChunk.insertMany(docsToSave.slice(i, i + 150), { ordered: false });
    }

    // 6. Generate 4-5 suggested questions from the initial representative chunks (never fails indexing)
    const suggestedQuestions = await generateSuggestedQuestionsForChunks(
      chunkDescriptors.slice(0, 6),
      safeFileName,
    );

    await Document.findByIdAndUpdate(parentDocId, {
      $set: {
        status: "ready",
        chunkCount: docsToSave.length,
        totalChunks: docsToSave.length,
        embeddedChunks: docsToSave.length,
        pages: totalPages,
        totalPageCount: totalPages,
        indexedPageCount: indexedPages,
        vectorTier: targetTier,
        indexingProgress: targetProgress,
        suggestedQuestions,
        errorMessage: null,
      },
    });

    logger.info("pdf_background_indexing_complete", {
      documentId: String(parentDocId),
      chunks: docsToSave.length,
      indexedPages,
      totalPages,
      vectorTier: targetTier,
    });
  } catch (processingError) {
    logger.error("pdf_processing_failed", {
      error: processingError.message,
      documentId: String(parentDocId),
    });

    // Clean up any partially inserted chunks on mid-way failure
    try {
      await DocumentChunk.deleteMany({ documentId: parentDocId });
    } catch (chunkCleanupErr) {
      logger.error("chunk_cleanup_failed", {
        error: chunkCleanupErr.message,
        documentId: String(parentDocId),
      });
    }

    // Clean up orphaned Cloudinary raw asset or local fallback file on ingestion failure
    if (uploadedPublicId) {
      try {
        await cloudinary.uploader.destroy(uploadedPublicId, { resource_type: "raw" });
      } catch (destroyErr) {
        logger.error("cloudinary_cleanup_failed", { error: destroyErr.message });
      }
    }
    await deleteLocalFallbackPdf(parentDocId);
    bufferCache.delete(String(parentDocId));

    // Update document status to 'failed' and save errorMessage
    try {
      await Document.findByIdAndUpdate(parentDocId, {
        $set: {
          status: "failed",
          errorMessage: processingError.message || "Document processing failed.",
          totalChunks: 0,
          embeddedChunks: 0,
          indexingProgress: 0,
        },
      });
    } catch (statusErr) {
      logger.error("document_failed_status_update_error", {
        error: statusErr.message,
        documentId: String(parentDocId),
      });
    }
  }
};

export const uploadAndProcessPDF = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded.", message: "No file uploaded." });
    }

    if (!isValidPdfMagicBytes(req.file.buffer)) {
      return res.status(400).json({
        error: "Invalid PDF file: magic byte signature (%PDF-) verification failed.",
        message: "Invalid PDF file: magic byte signature (%PDF-) verification failed.",
      });
    }

    const safeFileName = sanitizeFileName(req.file.originalname);

    const { workspace_id } = req.body;
    const workspaceId = (workspace_id && mongoose.Types.ObjectId.isValid(workspace_id))
      ? new mongoose.Types.ObjectId(workspace_id)
      : undefined;

    // Quota Enforcement (Storage MB and Max Documents)
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const quota = await getUserQuotaStatus(user);
    const incomingFileSize = req.file.size || req.file.buffer?.length || 0;

    if (quota.documents.used >= quota.documents.limit) {
      return res.status(403).json({
        success: false,
        error: "Document limit reached for your plan. Delete an old PDF or upgrade your plan.",
        message: "Document limit reached for your plan. Delete an old PDF or upgrade your plan.",
        quota,
      });
    }

    if (quota.storage.usedBytes + incomingFileSize > quota.storage.limitBytes) {
      return res.status(403).json({
        success: false,
        error: "Storage quota exceeded. Free up space in My Documents to upload this file.",
        message: "Storage quota exceeded. Free up space in My Documents to upload this file.",
        quota,
      });
    }

    const formatBytes = (bytes) => {
      if (!bytes || bytes === 0) return "0 KB";
      const k = 1024;
      const sizes = ["Bytes", "KB", "MB", "GB"];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
    };

    const fileSizeNum = req.file.size || req.file.buffer?.length || 0;

    // Create the document record immediately with 'processing' status
    const parentDoc = await Document.create({
      userId: req.user._id,
      workspace_id: workspaceId,
      fileName: safeFileName,
      name: safeFileName,
      pdfUrl: "",
      cloudinaryPublicId: null,
      publicId: null,
      fileSize: fileSizeNum,
      size: formatBytes(fileSizeNum),
      pages: 1,
      totalPageCount: 1,
      indexedPageCount: 0,
      vectorTier: "100%",
      indexingProgress: 0,
      status: "processing",
    });

    // Dispatch Cloudinary upload + text extraction + batched embeddings asynchronously
    const fileBuffer = req.file.buffer;
    setImmediate(() => {
      processDocumentInBackground({
        parentDocId: parentDoc._id,
        userId: req.user._id,
        workspaceId,
        fileBuffer,
        safeFileName,
      });
    });

    return res.status(202).json({
      success: true,
      message: "Document accepted for background upload and indexing.",
      document: parentDoc,
    });
  } catch (error) {
    logger.error("upload_and_process_pdf_root_failed", { error: error.message });
    return res.status(500).json({ message: "Failed to upload and process PDF" });
  }
};

/**
 * Expands vector index tier for large documents (e.g. 25% -> 50% -> 75% -> complete).
 */
export const expandVectorTier = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?._id || req.user?.id;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Valid document ID is required." });
    }

    const doc = await Document.findOne({
      _id: new mongoose.Types.ObjectId(id),
      userId,
    });

    if (!doc) {
      return res.status(404).json({ message: "Document not found." });
    }

    if (doc.status !== "ready") {
      return res.status(400).json({ message: "Document is not in ready status." });
    }

    const totalPages = doc.totalPageCount || doc.pages || 1;
    const currentIndexed = doc.indexedPageCount || 0;

    if (doc.vectorTier === "complete" || doc.vectorTier === "100%" || currentIndexed >= totalPages) {
      doc.vectorTier = "complete";
      doc.indexedPageCount = totalPages;
      doc.indexingProgress = 100;
      await doc.save();
      return res.status(200).json({
        message: "Document is already fully vectorized.",
        document: doc,
      });
    }

    // Determine next tier and target page range
    let nextTier = "complete";
    let targetProgress = 100;
    let targetPage = totalPages;

    if (doc.vectorTier === "25%") {
      nextTier = "50%";
      targetProgress = 50;
      targetPage = Math.ceil(totalPages * 0.5);
    } else if (doc.vectorTier === "50%") {
      nextTier = "75%";
      targetProgress = 75;
      targetPage = Math.ceil(totalPages * 0.75);
    } else if (doc.vectorTier === "75%") {
      nextTier = "complete";
      targetProgress = 100;
      targetPage = totalPages;
    }

    const startPage = currentIndexed + 1;
    const endPage = Math.min(targetPage, totalPages);

    if (startPage > endPage) {
      doc.vectorTier = "complete";
      doc.indexedPageCount = totalPages;
      doc.indexingProgress = 100;
      await doc.save();
      return res.status(200).json({
        message: "All pages are already indexed.",
        document: doc,
      });
    }

    // 1. Load PDF buffer from cache, local disk fallback, or Cloudinary
    const { pdfBuffer, errorStatus, errorMessage } = await loadDocumentPdfBuffer(doc);
    if (!pdfBuffer) {
      return res.status(errorStatus || 502).json({
        message: errorMessage || "Failed to load PDF stream from storage for expansion.",
      });
    }

    // 2. Extract only the incremental page slice [startPage, endPage]
    const parsedData = await extractPdfPages(pdfBuffer, startPage, endPage);
    const textToIndex = parsedData.fullText;

    if (!textToIndex || textToIndex.trim().length === 0) {
      doc.indexedPageCount = endPage;
      doc.vectorTier = endPage >= totalPages ? "complete" : nextTier;
      doc.indexingProgress = endPage >= totalPages ? 100 : targetProgress;
      await doc.save();
      return res.status(200).json({
        message: `Indexed up to page ${endPage} (no additional text found in this range).`,
        document: doc,
      });
    }

    // 3. Chunk and vectorize incremental slice with exact page numbers and text cleaning
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 800,
      chunkOverlap: 120,
      separators: ["\n\n", "\n", ". ", "? ", "! ", " ", ""],
    });

    const chunkDescriptors = [];
    for (const pageItem of parsedData.pages) {
      const cleanedPageText = cleanExtractedText(pageItem.text);
      if (!cleanedPageText || !cleanedPageText.trim()) continue;
      const pageChunks = await splitter.splitText(cleanedPageText);
      for (const chunkText of pageChunks) {
        const cleanedChunk = cleanExtractedText(chunkText);
        if (!cleanedChunk || !cleanedChunk.trim()) continue;
        chunkDescriptors.push({
          pageNumber: pageItem.pageNumber || startPage,
          text: cleanedChunk,
        });
      }
    }

    let docsToSave = [];
    if (chunkDescriptors.length > 0) {
      const chunkTexts = chunkDescriptors.map((c) => c.text);
      const embeddings = await getLocalEmbeddingsBatch(chunkTexts, 16);
      docsToSave = chunkDescriptors.map((desc, i) => ({
        documentId: doc._id,
        userId: req.user._id,
        workspace_id: doc.workspace_id,
        fileName: doc.fileName || doc.name,
        text: desc.text,
        embedding: embeddings[i],
        metadata: {
          pageNumber: desc.pageNumber,
        },
      }));
      for (let i = 0; i < docsToSave.length; i += 150) {
        await DocumentChunk.insertMany(docsToSave.slice(i, i + 150), { ordered: false });
      }
    }

    // 4. Update document metadata
    const updatedChunkCount = (doc.chunkCount || 0) + docsToSave.length;
    doc.chunkCount = updatedChunkCount;
    doc.totalChunks = updatedChunkCount;
    doc.embeddedChunks = updatedChunkCount;
    doc.indexedPageCount = endPage;
    doc.vectorTier = endPage >= totalPages ? "complete" : nextTier;
    doc.indexingProgress = endPage >= totalPages ? 100 : targetProgress;
    await doc.save();

    return res.status(200).json({
      message: `Expanded index to ${doc.vectorTier} (${endPage}/${totalPages} pages, +${docsToSave.length} chunks).`,
      document: doc,
    });
  } catch (error) {
    logger.error("expand_vector_tier_failed", { error: error.message });
    return res.status(500).json({ message: "Failed to expand vector tier" });
  }
};

export const listDocuments = async (req, res) => {
  try {
    const docs = await Document.find({ userId: req.user._id }).sort({ uploadedAt: -1 });
    return res.status(200).json(docs);
  } catch (error) {
    return res.status(500).json({ message: "Failed to retrieve documents" });
  }
};

/**
 * Returns cached suggestedQuestions for a document, or generates and caches them
 * on-demand from its existing DocumentChunk records if not yet populated.
 */
export const getDocumentSuggestions = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Valid document ID is required." });
    }

    const doc = await Document.findOne({
      _id: new mongoose.Types.ObjectId(id),
      userId: req.user._id,
    });

    if (!doc) {
      return res.status(404).json({ message: "Document not found." });
    }

    if (Array.isArray(doc.suggestedQuestions) && doc.suggestedQuestions.length > 0) {
      return res.status(200).json({ suggestedQuestions: doc.suggestedQuestions });
    }

    const chunks = await DocumentChunk.find({
      documentId: doc._id,
      userId: req.user._id,
    })
      .sort({ "metadata.pageNumber": 1, _id: 1 })
      .limit(6)
      .select("text metadata")
      .lean();

    if (!chunks || chunks.length === 0) {
      return res.status(200).json({ suggestedQuestions: [] });
    }

    const suggestedQuestions = await generateSuggestedQuestionsForChunks(
      chunks,
      doc.fileName || doc.name || "document.pdf",
    );

    await Document.updateOne(
      { _id: doc._id, userId: req.user._id },
      { $set: { suggestedQuestions } },
    );

    return res.status(200).json({ suggestedQuestions });
  } catch (error) {
    logger.error("get_document_suggestions_failed", { error: error.message });
    return res.status(500).json({ message: "Failed to generate suggested questions." });
  }
};

export const deleteDocument = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Valid document ID is required" });
    }

    const doc = await Document.findOne({ _id: id, userId: req.user._id });
    if (!doc) {
      return res.status(404).json({ message: "Document not found" });
    }

    if (doc.cloudinaryPublicId) {
      try {
        await cloudinary.uploader.destroy(doc.cloudinaryPublicId, { resource_type: "raw" });
      } catch (cloudinaryErr) {
        logger.error("cloudinary_pdf_delete_failed", { error: cloudinaryErr.message });
      }
    }

    await DocumentChunk.deleteMany({ documentId: doc._id, userId: req.user._id });
    await Document.deleteOne({ _id: doc._id, userId: req.user._id });
    await deleteLocalFallbackPdf(doc._id);
    bufferCache.delete(String(doc._id));

    return res.status(200).json({ message: "Document and its chunks deleted successfully" });
  } catch (error) {
    return res.status(500).json({ message: "Failed to delete document" });
  }
};

// Bounded in-memory LRU cache for recent PDF buffers to prevent V8 heap OOM
const bufferCache = new Map(); // key: docId, value: { buffer, timestamp }
const CACHE_TTL = 1000 * 60 * 10; // 10 minutes
const MAX_CACHE_ENTRIES = 20;

const getCachedPdfBuffer = (cacheKey) => {
  const cached = bufferCache.get(cacheKey);
  if (!cached) return null;
  if (Date.now() - cached.timestamp >= CACHE_TTL) {
    bufferCache.delete(cacheKey);
    return null;
  }
  // Refresh LRU order
  bufferCache.delete(cacheKey);
  bufferCache.set(cacheKey, cached);
  return cached.buffer;
};

const setCachedPdfBuffer = (cacheKey, buffer) => {
  if (bufferCache.has(cacheKey)) {
    bufferCache.delete(cacheKey);
  } else if (bufferCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = bufferCache.keys().next().value;
    if (oldestKey !== undefined) {
      bufferCache.delete(oldestKey);
    }
  }
  bufferCache.set(cacheKey, { buffer, timestamp: Date.now() });
};

export const streamDocumentPdf = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?._id || req.user?.id;

    if (!id) {
      return res.status(400).json({ message: "Document ID is required" });
    }

    let document = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      document = await Document.findOne({ _id: id, userId });
    }
    if (!document) {
      document = await Document.findOne({
        userId,
        $or: [{ fileName: id }, { cloudinaryPublicId: id }, { id: id }],
      });
    }

    if (!document) {
      return res.status(404).json({ message: "Document not found or unauthorized" });
    }

    if (document.status === "failed") {
      return res.status(422).json({
        message: document.errorMessage || "Document processing failed.",
        status: "failed",
      });
    }

    if (document.status === "processing" && !getCachedPdfBuffer(String(document._id || id)) && !document.pdfUrl) {
      return res.status(409).json({
        message: "Document is still uploading/indexing. Please retry shortly.",
        status: "processing",
      });
    }

    const cacheKey = String(document._id || id);
    const { pdfBuffer, errorStatus, errorMessage } = await loadDocumentPdfBuffer(document);
    if (!pdfBuffer) {
      return res.status(errorStatus || 502).json({
        message: errorMessage || "Failed to fetch document PDF",
      });
    }

    const totalSize = pdfBuffer.length;
    const etag = `"${cacheKey}-${totalSize}"`;

    // Strict inline headers that satisfy browser CORS, pdf.js Range streaming, and disarm IDM
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(document.name || document.fileName || "document.pdf")}"`);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("ETag", etag);
    res.setHeader("X-Content-Type-Options", "nosniff");

    const rangeHeader = req.headers.range;
    if (rangeHeader && typeof rangeHeader === "string" && totalSize > 0) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.setHeader("Content-Range", `bytes */${totalSize}`);
        return res.status(416).end();
      }

      const [, startStr, endStr] = match;
      let start;
      let end;

      if (startStr === "" && endStr === "") {
        res.setHeader("Content-Range", `bytes */${totalSize}`);
        return res.status(416).end();
      } else if (startStr === "") {
        // Suffix byte range: bytes=-<suffixLength>
        const suffixLength = Number.parseInt(endStr, 10);
        if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
          res.setHeader("Content-Range", `bytes */${totalSize}`);
          return res.status(416).end();
        }
        start = Math.max(0, totalSize - suffixLength);
        end = totalSize - 1;
      } else {
        start = Number.parseInt(startStr, 10);
        end = endStr !== "" ? Number.parseInt(endStr, 10) : totalSize - 1;
      }

      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start >= totalSize ||
        end < start
      ) {
        res.setHeader("Content-Range", `bytes */${totalSize}`);
        return res.status(416).end();
      }

      end = Math.min(end, totalSize - 1);
      const chunk = pdfBuffer.subarray(start, end + 1);

      res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
      res.setHeader("Content-Length", chunk.length);
      return res.status(206).end(chunk);
    }

    res.setHeader("Content-Length", totalSize);
    return res.status(200).end(pdfBuffer);
  } catch (error) {
    console.error("[STREAM_PDF_ERROR]:", error);
    if (!res.headersSent) {
      return res.status(500).json({ message: "Internal server error streaming document" });
    }
  }
};

export const getDocumentPagePreview = async (req, res) => {
  try {
    const { id } = req.params;
    const page = parseInt(req.query.page, 10) || 1;
    const userId = req.user?._id || req.user?.id;

    let document = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      document = await Document.findOne({ _id: id, userId });
    }
    if (!document) {
      document = await Document.findOne({
        userId,
        $or: [{ fileName: id }, { cloudinaryPublicId: id }, { id: id }],
      });
    }

    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    if (document.status === "failed") {
      return res.status(422).json({
        message: document.errorMessage || "Document processing failed.",
        status: "failed",
      });
    }

    if (document.status === "processing" && !getCachedPdfBuffer(String(document._id || id)) && !document.pdfUrl) {
      return res.status(409).json({
        message: "Document is still uploading/indexing. Please retry shortly.",
        status: "processing",
      });
    }

    const { pdfBuffer, errorStatus, errorMessage } = await loadDocumentPdfBuffer(document);
    if (!pdfBuffer) {
      return res.status(errorStatus || 502).json({
        message: errorMessage || "Failed to fetch asset from storage",
      });
    }

    // Render requested page to JPEG
    const { imageBuffer, totalPages } = await renderPdfPageToJpeg(pdfBuffer, page, 2.0);

    // Stream JPEG directly
    res.setHeader("Access-Control-Expose-Headers", "X-Total-Pages");
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Content-Length", imageBuffer.length);
    res.setHeader("X-Total-Pages", String(totalPages));
    res.setHeader("Cache-Control", "private, no-transform, max-age=3600");

    return res.status(200).end(imageBuffer);
  } catch (error) {
    console.error("[NATIVE_PAGE_RENDER_ERROR]:", error);
    if (!res.headersSent) {
      return res.status(500).json({ message: "Failed to render document page" });
    }
  }
};

export const searchChunks = async (req, res) => {
  const { query, generateResponse = false } = req.body || {};

  try {
    if (typeof query !== "string" || !query.trim()) {
      return res.status(400).json({
        success: false,
        message: "Search query must be a non-empty string.",
      });
    }

    const dbName = mongoose.connection.name;
    const collectionName = DocumentChunk.collection.name;

    logger.info("rag_search_context", { dbName, collectionName });

    const queryVector = await getEmbedding(cleanExtractedText(query));

    let results = [];
    try {
      results = await DocumentChunk.aggregate([
        {
          $vectorSearch: {
            index: "vector_index",
            path: "embedding",
            queryVector: queryVector,
            numCandidates: 200,
            limit: 3,
            filter: { userId: req.user._id },
          },
        },
        {
          $project: {
            _id: 1,
            text: 1,
            fileName: 1,
            metadata: 1,
            score: { $meta: "vectorSearchScore" },
          },
        },
      ]);
    } catch (vectorSearchError) {
      const allChunks = await DocumentChunk.find({ userId: req.user._id }).lean();
      results = scoreAndSortChunks(queryVector, allChunks, 3);
    }

    if (!generateResponse) {
      return res.json({ mode: "search", results });
    }

    if (results.length === 0) {
      return res.json({
        mode: "generate",
        answer: "I cannot find sufficient evidence in the uploaded documents to answer this question.",
        sources: [],
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        success: false,
        message: "Generation service is not configured.",
      });
    }

    const contextText = results.map((doc) => cleanExtractedText(doc.text || "")).join("\n\n");
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    const prompt = `
You are a helpful assistant for the NexusNode AI system.
Use the following pieces of retrieved context to answer the user's question.
If you don't know the answer based on the context, just say you don't know.

CONTEXT:
${contextText}

USER QUESTION:
${query}

ANSWER:
`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    res.json({
      mode: "generate",
      answer: responseText,
      sources: [...new Set(results.map((r) => r.fileName))],
    });
  } catch (error) {
    logger.error("rag_search_failed", {
      error: error.message,
      query: query || "",
    });
    res.status(500).json({ message: "Failed to execute search query" });
  }
};

export const uploadDocument = uploadAndProcessPDF;
