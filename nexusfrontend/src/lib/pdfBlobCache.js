import { getPdfArrayBuffer, invalidatePdfCache, clearPdfCache } from "@/lib/pdfCache";

const blobCache = new Map();

/**
 * Retrieves a cached Blob URL for a document, using the in-memory ArrayBuffer cache.
 */
export async function getPdfBlobUrl({
  documentId,
  customUrl,
  baseUrl,
  forceRefresh = false,
}) {
  const cacheKey = documentId ? String(documentId) : customUrl;
  if (!cacheKey) {
    throw new Error("Missing documentId or customUrl for PDF retrieval.");
  }

  if (!forceRefresh && blobCache.has(cacheKey)) {
    return blobCache.get(cacheKey);
  }

  const arrayBuffer = await getPdfArrayBuffer({
    documentId,
    customUrl,
    baseUrl,
    forceRefresh,
  });

  const pdfBlob = new Blob([arrayBuffer], { type: "application/pdf" });
  const newBlobUrl = URL.createObjectURL(pdfBlob);

  const oldBlobUrl = blobCache.get(cacheKey);
  if (oldBlobUrl && oldBlobUrl !== newBlobUrl) {
    try {
      URL.revokeObjectURL(oldBlobUrl);
    } catch {
      // ignore
    }
  }

  blobCache.set(cacheKey, newBlobUrl);
  return newBlobUrl;
}

export function invalidatePdfBlob(documentId) {
  if (!documentId) return;
  const key = String(documentId);
  const existingUrl = blobCache.get(key);
  if (existingUrl) {
    try {
      URL.revokeObjectURL(existingUrl);
    } catch {
      // ignore
    }
    blobCache.delete(key);
  }
  invalidatePdfCache(documentId);
}
