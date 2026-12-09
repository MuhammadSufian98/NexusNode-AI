import { createRequire } from "module";
import fs from "fs/promises";
import { createReadStream } from "fs";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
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
  if (q.length > 110) {
    q = q.slice(0, 109).replace(/\s+\S*$/, "").trim();
  }
  if (!q.endsWith("?")) q += "?";
  if (GENERIC_QUESTION_PATTERNS.some((re) => re.test(q))) return "";
  return q;
};

const LEGACY_SUGGESTION_REGEX =
  /What does the document specify about|What key rules, requirements, or details apply to|structured or evaluated in the document|What main points are covered under|relate to the core conclusions|key findings, methods, or criteria are presented for|specify about Dr\./i;

const isLegacySuggestion = (q) => LEGACY_SUGGESTION_REGEX.test(String(q || ""));

const selectFourQuestions = (questions = [], offsetParam) => {
  const clean = questions.filter((q) => typeof q === "string" && q.trim() && !isLegacySuggestion(q));
  if (clean.length <= 4) return clean;

  if (offsetParam !== undefined && offsetParam !== "" && !Number.isNaN(Number(offsetParam))) {
    const start = Math.max(0, Math.floor(Number(offsetParam))) % clean.length;
    const out = [];
    for (let i = 0; i < 4; i++) {
      out.push(clean[(start + i) % clean.length]);
    }
    return out;
  }

  // Random 4-item sample from the accumulated pool
  const indices = Array.from({ length: clean.length }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices.slice(0, 4).sort((a, b) => a - b).map((idx) => clean[idx]);
};

/**
 * Generates concise, natural, answerable questions from substantive body chunks via Groq.
 * Never uses regex/template fallbacks.
 */
const generateLlmSuggestedQuestions = async (
  chunks = [],
  { existingQuestions = [], targetCount = 4, docTitle = "document.pdf" } = {},
) => {
  const bodyChunks = chunks.filter((c) => {
    const page = Number(c?.metadata?.pageNumber || c?.pageNumber || 1);
    return page >= 3;
  });
  const representativeChunks = (bodyChunks.length > 0 ? bodyChunks : chunks).slice(0, 6);
  if (representativeChunks.length === 0) {
    return [];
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
    return [];
  }

  const existingValidQuestions = existingQuestions.filter(
    (q) => typeof q === "string" && q.trim() && !isLegacySuggestion(q),
  );

  const prompt = `Based strictly on the NEW document excerpts below, write ${targetCount} concise, natural, answerable questions covering distinct topics in these excerpts. Do NOT ask about editors, committee members, authors, or cover-page titles. Do NOT repeat or paraphrase any of these existing questions: ${JSON.stringify(existingValidQuestions)}. Return ONLY a valid JSON array of ${targetCount} strings.

Document Excerpts:
${combinedExcerpt}`;

  try {
    const completion = await withTimeout(
      createResilientGroqCompletion(groq, {
        messages: [{ role: "user", content: prompt }],
        model: process.env.GROQ_SUGGESTIONS_MODEL || "openai/gpt-oss-20b",
        temperature: 0.35,
        max_tokens: 300,
      }),
      SUGGESTIONS_TIMEOUT_MS,
    );

    const rawContent = completion?.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error("Empty response from Groq suggestion generator.");
    }

    const strippedContent = String(rawContent)
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    let parsed;
    try {
      parsed = JSON.parse(strippedContent);
    } catch {
      const arrayMatch = strippedContent.match(/\[[\s\S]*\]/);
      if (arrayMatch) {
        try {
          parsed = JSON.parse(arrayMatch[0]);
        } catch {
          parsed = strippedContent.split(/\r?\n/);
        }
      } else {
        parsed = strippedContent.split(/\r?\n/);
      }
    }

    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : Object.values(parsed || {}).find((v) => Array.isArray(v)) || [];

    const deduped = [];
    const seen = new Set(existingValidQuestions.map((q) => q.trim().toLowerCase()));
    for (const item of rawList) {
      const q = normalizeQuestion(item);
      if (!q || isLegacySuggestion(q)) continue;
      const key = q.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(q);
      }
      if (deduped.length >= targetCount) break;
    }

    return deduped;
  } catch (err) {
    logger.warn("suggested_questions_llm_failed", {
      docTitle,
      error: err?.message || "Unknown error",
    });
    return [];
  }
};

/**
 * Generates and appends new unique LLM-written questions from a newly indexed batch
 * onto `doc.suggestedQuestions` in MongoDB, stripping any legacy template items.
 */
export async function appendBatchSuggestedQuestions(
  docId,
  newlyIndexedChunks = [],
  targetCount = 4,
) {
  if (!docId || !Array.isArray(newlyIndexedChunks) || newlyIndexedChunks.length === 0) {
    return [];
  }

  const doc = await Document.findById(docId);
  if (!doc) return [];

  const existingValid = (Array.isArray(doc.suggestedQuestions) ? doc.suggestedQuestions : [])
    .map((q) => String(q || "").trim())
    .filter((q) => q && !isLegacySuggestion(q));

  const newQuestions = await generateLlmSuggestedQuestions(newlyIndexedChunks, {
    existingQuestions: existingValid,
    targetCount,
    docTitle: doc.fileName || doc.name || "document.pdf",
  });

  const seen = new Set(existingValid.map((q) => q.toLowerCase()));
  const uniqueNew = newQuestions.filter((q) => {
    const key = q.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const merged = [...existingValid, ...uniqueNew];
  doc.suggestedQuestions = merged;
  await doc.save();
  return merged;
}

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

    // 6. Generate 4 natural LLM-written suggested questions from body chunks (never fails indexing)
    const suggestedQuestions = await generateLlmSuggestedQuestions(
      chunkDescriptors,
      { existingQuestions: [], targetCount: 4, docTitle: safeFileName },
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
    const isUnlimited = user.planTier === "unlimited";
    const maxDocuments = Number(user.limits?.maxDocuments || 0);
    const maxDocumentSizeMb = Number(user.limits?.maxDocumentSizeMb || 0);
    const maxFileSizeBytes = maxDocumentSizeMb * 1024 * 1024;

    if (!isUnlimited && quota.documents.used >= maxDocuments) {
      return res.status(403).json({
        success: false,
        error: "Document limit reached for your plan. Delete an old PDF or upgrade your plan.",
        message: "Document limit reached for your plan. Delete an old PDF or upgrade your plan.",
        quota,
      });
    }

    if (!isUnlimited && maxFileSizeBytes > 0 && incomingFileSize > maxFileSizeBytes) {
      return res.status(403).json({
        success: false,
        error: `File exceeds the ${maxDocumentSizeMb} MB per-document limit for your plan.`,
        message: `File exceeds the ${maxDocumentSizeMb} MB per-document limit for your plan.`,
        quota,
      });
    }

    if (!isUnlimited && quota.storage.limitBytes > 0 && quota.storage.usedBytes + incomingFileSize > quota.storage.limitBytes) {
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

    if (docsToSave.length > 0) {
      await appendBatchSuggestedQuestions(doc._id, docsToSave, 4).catch((err) => {
        logger.warn("append_batch_suggestions_failed", {
          documentId: String(doc._id),
          error: err?.message,
        });
      });
    }

    const refreshedDoc = await Document.findById(doc._id);
    const docPayload = refreshedDoc ? refreshedDoc.toObject() : doc.toObject();
    const totalPoolSize = Array.isArray(docPayload.suggestedQuestions)
      ? docPayload.suggestedQuestions.length
      : 0;
    docPayload.suggestedQuestions = selectFourQuestions(docPayload.suggestedQuestions);

    return res.status(200).json({
      message: `Expanded index to ${doc.vectorTier} (${endPage}/${totalPages} pages, +${docsToSave.length} chunks).`,
      document: docPayload,
      totalPoolSize,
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

    const existingQuestions = Array.isArray(doc.suggestedQuestions)
      ? doc.suggestedQuestions
      : [];
    const hasLegacyTemplate = existingQuestions.some((q) => isLegacySuggestion(q));
    const validQuestions = existingQuestions
      .map((q) => String(q || "").trim())
      .filter((q) => q && !isLegacySuggestion(q));

    if (validQuestions.length > 0 && !hasLegacyTemplate) {
      return res.status(200).json({
        suggestedQuestions: selectFourQuestions(validQuestions, req.query?.offset),
        totalPoolSize: validQuestions.length,
      });
    }

    let chunks = await DocumentChunk.find({
      documentId: doc._id,
      userId: req.user._id,
      "metadata.pageNumber": { $gte: 3 },
    })
      .sort({ "metadata.pageNumber": 1, _id: 1 })
      .limit(6)
      .select("text metadata")
      .lean();

    if (!chunks || chunks.length === 0) {
      chunks = await DocumentChunk.find({
        documentId: doc._id,
        userId: req.user._id,
      })
        .sort({ "metadata.pageNumber": 1, _id: 1 })
        .limit(6)
        .select("text metadata")
        .lean();
    }

    if (!chunks || chunks.length === 0) {
      return res.status(200).json({ suggestedQuestions: [], totalPoolSize: 0 });
    }

    const freshQuestions = await generateLlmSuggestedQuestions(chunks, {
      existingQuestions: [],
      targetCount: 4,
      docTitle: doc.fileName || doc.name || "document.pdf",
    });

    await Document.updateOne(
      { _id: doc._id, userId: req.user._id },
      { $set: { suggestedQuestions: freshQuestions } },
    );

    return res.status(200).json({
      suggestedQuestions: freshQuestions.slice(0, 4),
      totalPoolSize: freshQuestions.length,
    });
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
const CACHE_TTL = 1000 * 60 * 30; // 30 minutes
const MAX_CACHE_ENTRIES = 15;
const MAX_CACHE_FILE_BYTES = 25 * 1024 * 1024; // 25MB max per cached PDF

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
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_CACHE_FILE_BYTES) {
    return;
  }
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

const attachStreamCacheTee = (readableStream, expectedSize) => {
  if (expectedSize && expectedSize > MAX_CACHE_FILE_BYTES) {
    return null;
  }
  const chunks = [];
  let totalBytes = 0;
  let exceeded = false;

  readableStream.on("data", (chunk) => {
    if (exceeded) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    if (totalBytes + buf.length > MAX_CACHE_FILE_BYTES) {
      exceeded = true;
      chunks.length = 0;
      return;
    }
    chunks.push(buf);
    totalBytes += buf.length;
  });

  return () => {
    if (exceeded || totalBytes === 0) return null;
    return Buffer.concat(chunks, totalBytes);
  };
};

const HEADER_TIMEOUT_MS = 15000;

const isClientAbortError = (err) => {
  if (!err) return false;
  const code = err.code || err.cause?.code;
  const name = err.name || err.cause?.name;
  return (
    name === "AbortError" ||
    code === "ERR_STREAM_PREMATURE_CLOSE" ||
    code === "ECONNRESET" ||
    code === "EPIPE" ||
    code === "ERR_CANCELED"
  );
};

const parseByteRange = (rangeHeader, totalSize) => {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return { valid: false };

  const [, startStr, endStr] = match;
  if (startStr === "" && endStr === "") return { valid: false };

  let start;
  let end;

  if (startStr === "") {
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return { valid: false };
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
    return { valid: false };
  }

  return { valid: true, start, end: Math.min(end, totalSize - 1) };
};

const resolveLocalPdfFile = async (document) => {
  const candidates = [];
  if (typeof document.localPath === "string" && document.localPath.trim()) {
    candidates.push(path.resolve(document.localPath.trim()));
  }
  candidates.push(getLocalPdfPath(document._id));
  if (typeof document.pdfUrl === "string" && document.pdfUrl.startsWith("/local-pdf/")) {
    candidates.push(path.join(LOCAL_PDF_DIR, path.basename(document.pdfUrl)));
  }
  candidates.push(path.resolve(process.cwd(), "uploads", `${String(document._id)}.pdf`));

  for (const candidate of new Set(candidates)) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isFile() && stat.size > 0) {
        return { filePath: candidate, size: stat.size };
      }
    } catch {
      // Try next local candidate
    }
  }
  return null;
};

const buildCloudinaryStreamUrls = (document) => {
  const urls = [];
  if (typeof document.pdfUrl === "string" && /^https?:\/\//i.test(document.pdfUrl)) {
    urls.push(document.pdfUrl);
  }

  let publicId = document.cloudinaryPublicId || document.publicId;
  if (!publicId && typeof document.pdfUrl === "string") {
    const match = document.pdfUrl.match(/\/upload\/(?:v\d+\/)?([^\?]+)/);
    if (match && match[1]) {
      publicId = decodeURIComponent(match[1]);
    }
  }

  if (publicId) {
    const primaryResourceType = document.resourceType || "raw";
    urls.push(
      cloudinary.url(publicId, {
        resource_type: primaryResourceType,
        secure: true,
        sign_url: true,
      })
    );
    urls.push(
      cloudinary.utils.private_download_url(publicId, "pdf", {
        resource_type: primaryResourceType,
        type: "upload",
        attachment: false,
        expires_at: Math.floor(Date.now() / 1000) + 7200,
      })
    );
    if (primaryResourceType !== "image") {
      urls.push(
        cloudinary.url(publicId, {
          resource_type: "image",
          secure: true,
          sign_url: true,
        })
      );
    }
  }

  return [...new Set(urls.filter(Boolean))];
};

const fetchUpstreamWithHeaderTimeout = async (url, rangeHeader, res) => {
  const controller = new AbortController();
  const onClientClose = () => {
    if (!res.writableFinished) {
      controller.abort(new Error("Client closed connection"));
    }
  };
  res.once("close", onClientClose);

  const headerTimer = setTimeout(() => {
    controller.abort(new Error(`Upstream response headers timed out after ${HEADER_TIMEOUT_MS}ms`));
  }, HEADER_TIMEOUT_MS);

  try {
    const headers = {};
    if (rangeHeader && typeof rangeHeader === "string") {
      headers.Range = rangeHeader;
    }
    return await fetch(url, {
      redirect: "follow",
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(headerTimer);
    res.off("close", onClientClose);
  }
};

const setCommonPdfHeaders = (res, document, etag) => {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${encodeURIComponent(document.name || document.fileName || "document.pdf")}"`
  );
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "private, max-age=3600");
  if (etag) {
    res.setHeader("ETag", etag);
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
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
    const rangeHeader = req.headers.range;

    // 1. Fast path: serve from in-memory LRU cache if already present
    const cachedBuffer = getCachedPdfBuffer(cacheKey);
    if (cachedBuffer) {
      const totalSize = cachedBuffer.length;
      setCommonPdfHeaders(res, document, `"${cacheKey}-${totalSize}"`);

      if (rangeHeader && typeof rangeHeader === "string" && totalSize > 0) {
        const parsed = parseByteRange(rangeHeader, totalSize);
        if (!parsed.valid) {
          res.setHeader("Content-Range", `bytes */${totalSize}`);
          return res.status(416).end();
        }
        const chunk = cachedBuffer.subarray(parsed.start, parsed.end + 1);
        res.setHeader("Content-Range", `bytes ${parsed.start}-${parsed.end}/${totalSize}`);
        res.setHeader("Content-Length", chunk.length);
        return res.status(206).end(chunk);
      }

      res.setHeader("Content-Length", totalSize);
      return res.status(200).end(cachedBuffer);
    }

    // 2. Local disk fallback: stream directly with fs.createReadStream + Range support
    const localFile = await resolveLocalPdfFile(document);
    if (localFile) {
      const { filePath, size: totalSize } = localFile;
      setCommonPdfHeaders(res, document, `"${cacheKey}-${totalSize}"`);

      let streamOpts;
      if (rangeHeader && typeof rangeHeader === "string" && totalSize > 0) {
        const parsed = parseByteRange(rangeHeader, totalSize);
        if (!parsed.valid) {
          res.setHeader("Content-Range", `bytes */${totalSize}`);
          return res.status(416).end();
        }
        res.setHeader("Content-Range", `bytes ${parsed.start}-${parsed.end}/${totalSize}`);
        res.setHeader("Content-Length", parsed.end - parsed.start + 1);
        res.status(206);
        streamOpts = { start: parsed.start, end: parsed.end };
      } else {
        res.setHeader("Content-Length", totalSize);
        res.status(200);
      }

      const fileStream = createReadStream(filePath, streamOpts);
      const finalizeTee = !rangeHeader ? attachStreamCacheTee(fileStream, totalSize) : null;
      try {
        await pipeline(fileStream, res);
        const cachedBuf = finalizeTee?.();
        if (cachedBuf) {
          setCachedPdfBuffer(cacheKey, cachedBuf);
        }
      } catch (streamErr) {
        if (!isClientAbortError(streamErr)) {
          throw streamErr;
        }
      }
      return;
    }

    // 3. Upstream Cloudinary streaming: forward Range header, 15s header-only timeout, signed URL fallback
    const candidateUrls = buildCloudinaryStreamUrls(document);
    if (candidateUrls.length === 0) {
      return res.status(400).json({ message: "No PDF asset URL available for document." });
    }

    let upstreamRes = null;
    let lastStatus = null;
    let lastError = null;

    for (const url of candidateUrls) {
      if (res.destroyed || res.writableEnded) {
        return;
      }
      try {
        const candidateRes = await fetchUpstreamWithHeaderTimeout(url, rangeHeader, res);

        if (candidateRes.status === 416) {
          const contentRange = candidateRes.headers.get("content-range");
          if (contentRange) res.setHeader("Content-Range", contentRange);
          await candidateRes.body?.cancel?.().catch(() => {});
          return res.status(416).end();
        }

        if (candidateRes.ok && candidateRes.body) {
          upstreamRes = candidateRes;
          break;
        }

        lastStatus = candidateRes.status;
        await candidateRes.body?.cancel?.().catch(() => {});

        // Retry with signed/fallback URLs on 401/403/404 or transient upstream errors
        if (![401, 403, 404, 408, 429].includes(candidateRes.status) && candidateRes.status < 500) {
          break;
        }
      } catch (err) {
        if (res.destroyed || res.writableEnded) {
          return;
        }
        lastError = err;
        logger.warn("pdf_stream_upstream_attempt_failed", {
          documentId: cacheKey,
          error: err?.message,
        });
      }
    }

    if (!upstreamRes) {
      if (lastError && !lastStatus) {
        throw lastError;
      }
      return res.status(lastStatus >= 400 ? lastStatus : 502).json({
        message: "Failed to fetch asset from upstream storage.",
      });
    }

    const upstreamEtag = upstreamRes.headers.get("etag") || `"${cacheKey}"`;
    setCommonPdfHeaders(res, document, upstreamEtag);

    const upstreamAcceptRanges = upstreamRes.headers.get("accept-ranges");
    if (upstreamAcceptRanges) {
      res.setHeader("Accept-Ranges", upstreamAcceptRanges);
    }
    const upstreamContentRange = upstreamRes.headers.get("content-range");
    if (upstreamContentRange) {
      res.setHeader("Content-Range", upstreamContentRange);
    }
    const upstreamContentLength = upstreamRes.headers.get("content-length");
    if (upstreamContentLength) {
      res.setHeader("Content-Length", upstreamContentLength);
    }

    res.status(upstreamRes.status);

    const nodeStream = Readable.fromWeb(upstreamRes.body);
    const parsedLength = upstreamContentLength ? Number.parseInt(upstreamContentLength, 10) : 0;
    const finalizeTee =
      upstreamRes.status === 200 && !rangeHeader
        ? attachStreamCacheTee(nodeStream, Number.isFinite(parsedLength) ? parsedLength : 0)
        : null;
    try {
      await pipeline(nodeStream, res);
      const cachedBuf = finalizeTee?.();
      if (cachedBuf) {
        setCachedPdfBuffer(cacheKey, cachedBuf);
      }
    } catch (streamErr) {
      if (!isClientAbortError(streamErr)) {
        throw streamErr;
      }
    }
  } catch (error) {
    if (isClientAbortError(error) || res.destroyed || res.writableEnded) {
      return;
    }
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
