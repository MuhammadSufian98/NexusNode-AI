import { getPdfArrayBuffer, invalidatePdfCache, clearPdfCache } from "@/lib/pdfCache";

const MAX_BLOB_CACHE_ENTRIES = 12;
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
    const existing = blobCache.get(cacheKey);
    blobCache.delete(cacheKey);
    blobCache.set(cacheKey, existing);
    return existing;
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
    blobCache.delete(cacheKey);
  }

  if (blobCache.size >= MAX_BLOB_CACHE_ENTRIES) {
    const oldestKey = blobCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldestUrl = blobCache.get(oldestKey);
      if (oldestUrl) {
        try {
          URL.revokeObjectURL(oldestUrl);
        } catch {
          // ignore
        }
      }
      blobCache.delete(oldestKey);
    }
  }

  blobCache.set(cacheKey, newBlobUrl);
  return newBlobUrl;
}

export function clearPdfBlobCache() {
  for (const url of blobCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
  blobCache.clear();
  clearPdfCache();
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
