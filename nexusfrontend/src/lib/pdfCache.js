import API_BASE_URL from "@/lib/apiBaseUrl";

// Module-level shared in-memory ArrayBuffer cache (bounded LRU)
// Key: documentId (or cacheKey) -> Value: ArrayBuffer
const MAX_PDF_CACHE_ENTRIES = 12;
const arrayBufferCache = new Map();
const inFlightRequests = new Map();
// Cache memoized { data: Uint8Array } object wrappers so react-pdf receives referentially stable file prop
const pdfObjectCache = new Map();

function setLruEntry(map, key, value) {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= MAX_PDF_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

/**
 * Retrieves cached in-memory PDF data or fetches the binary as an ArrayBuffer once.
 * Returns a referentially stable object { data: Uint8Array } directly consumable by react-pdf <Document file={...}>.
 * This completely prevents IDM (Internet Download Manager) from intercepting downloads or throwing "Failed to fetch",
 * and avoids re-mounting the react-pdf worker or canvas on re-renders.
 *
 * @param {Object} options
 * @param {string} [options.documentId] - Unique ID of the document in MongoDB
 * @param {string} [options.customUrl] - Custom stream or direct URL if provided
 * @param {string} [options.baseUrl] - API Base URL override
 * @param {boolean} [options.forceRefresh] - Invalidate and re-fetch if true
 * @returns {Promise<{ data: Uint8Array }>}
 */
export async function getPdfData({
  documentId,
  customUrl,
  baseUrl,
  forceRefresh = false,
}) {
  const cacheKey = documentId ? String(documentId) : customUrl;

  if (!forceRefresh && cacheKey && pdfObjectCache.has(cacheKey)) {
    const cached = pdfObjectCache.get(cacheKey);
    setLruEntry(pdfObjectCache, cacheKey, cached);
    return cached;
  }

  const buffer = await getPdfArrayBuffer({
    documentId,
    customUrl,
    baseUrl,
    forceRefresh,
  });

  const stableObject = { data: new Uint8Array(buffer) };
  if (cacheKey) {
    setLruEntry(pdfObjectCache, cacheKey, stableObject);
  }
  return stableObject;
}

/**
 * Fetches and caches the raw ArrayBuffer for a PDF document.
 *
 * @param {Object} options
 * @param {string} [options.documentId]
 * @param {string} [options.customUrl]
 * @param {string} [options.baseUrl]
 * @param {boolean} [options.forceRefresh]
 * @returns {Promise<ArrayBuffer>}
 */
export async function getPdfArrayBuffer({
  documentId,
  customUrl,
  baseUrl,
  forceRefresh = false,
}) {
  const effectiveBaseUrl = (baseUrl || API_BASE_URL || "http://localhost:5000").replace(/\/$/, "");
  const cacheKey = documentId ? String(documentId) : customUrl;

  if (!cacheKey) {
    throw new Error("Missing documentId or customUrl for PDF retrieval.");
  }

  // 1. Instant 0ms cache retrieval
  if (!forceRefresh && arrayBufferCache.has(cacheKey)) {
    return arrayBufferCache.get(cacheKey);
  }

  // 2. In-flight request deduplication
  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const fetchPromise = (async () => {
    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("token") ||
            localStorage.getItem("jwt") ||
            localStorage.getItem("authToken")
          : null;

      let targetUrl = customUrl;
      if (!targetUrl && documentId) {
        targetUrl = `${effectiveBaseUrl}/api/rag/documents/${documentId}/preview-stream?raw=1`;
      } else if (targetUrl && !targetUrl.includes("raw=1")) {
        targetUrl += targetUrl.includes("?") ? "&raw=1" : "?raw=1";
      }

      const headers = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const response = await fetch(targetUrl, {
        method: "GET",
        headers,
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error(
          `Failed to load PDF (${response.status} ${response.statusText})`
        );
      }

      const buffer = await response.arrayBuffer();
      setLruEntry(arrayBufferCache, cacheKey, buffer);
      return buffer;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

/**
 * Invalidate a cached PDF ArrayBuffer when a document is updated or deleted.
 *
 * @param {string} documentId
 */
export function invalidatePdfCache(documentId) {
  if (!documentId) return;
  const key = String(documentId);
  arrayBufferCache.delete(key);
  pdfObjectCache.delete(key);
}

/**
 * Alias for fetching ArrayBuffer directly by documentId
 */
export async function fetchPdfBytes(documentId, baseUrl) {
  return getPdfArrayBuffer({ documentId, baseUrl });
}

export async function getCachedPdfBuffer(documentId, baseUrl) {
  return getPdfArrayBuffer({ documentId, baseUrl });
}

/**
 * Background-prefetch a PDF ArrayBuffer into the in-memory LRU cache without throwing.
 * @param {string} documentId
 * @param {string} [baseUrl]
 */
export function prefetchPdf(documentId, baseUrl) {
  if (!documentId || typeof window === "undefined") return;
  getPdfData({ documentId: String(documentId), baseUrl }).catch(() => {
    // Silent background prefetch
  });
}

/**
 * Clear all cached PDF ArrayBuffers from memory.
 */
export function clearPdfCache() {
  arrayBufferCache.clear();
  pdfObjectCache.clear();
}
