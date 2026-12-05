import {
  getRequest,
  postRequest,
  deleteRequest,
  uploadRequest,
} from "@/lib/httpClient";
import API_BASE_URL from "@/lib/apiBaseUrl";

/**
 * Fetch all documents in the vault
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function fetchDocuments(config = {}) {
  return getRequest("/api/rag/documents", {}, config);
}

/**
 * Upload a PDF document
 * @param {File|Blob|FormData} fileOrFormData - PDF File or FormData
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function uploadDocument(fileOrFormData, config = {}) {
  let formData;
  if (typeof FormData !== "undefined" && fileOrFormData instanceof FormData) {
    formData = fileOrFormData;
  } else {
    formData = new FormData();
    formData.append("pdf", fileOrFormData);
  }
  return uploadRequest("/api/rag/upload", formData, config);
}

/**
 * Delete a document by ID
 * @param {string} id - Document ID
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function deleteDocument(id, config = {}) {
  return deleteRequest(`/api/rag/documents/${id}`, config);
}

/**
 * Expand vector index tier for a document
 * @param {string} id - Document ID
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function expandVectorTier(id, config = {}) {
  return postRequest(`/api/rag/documents/${id}/expand-vector-tier`, {}, config);
}

/**
 * Fetch document-specific suggested questions
 * @param {string} id - Document ID
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function fetchDocumentSuggestions(id, config = {}) {
  return getRequest(`/api/rag/documents/${id}/suggestions`, {}, config);
}

/**
 * Fetch structural knowledge tree for a document
 * @param {string} id - Document ID
 * @param {object} [config={}]
 * @param {{ refresh?: boolean }} [options={}]
 * @returns {Promise<any>}
 */
export async function fetchDocumentTree(id, config = {}, options = {}) {
  const params = options?.refresh ? { refresh: "true" } : {};
  return getRequest(`/api/documents/${id}/tree`, params, config);
}

/**
 * Fetch role-adaptive AI Research Companion & Study Studio payload for a document
 * @param {string} id - Document ID
 * @param {object} [config={}]
 * @param {{ role?: string, refresh?: boolean }} [options={}]
 * @returns {Promise<any>}
 */
export async function fetchDocumentCompanion(id, config = {}, options = {}) {
  const params = {
    ...(options?.role ? { role: options.role } : {}),
    ...(options?.refresh ? { refresh: "true" } : {}),
  };
  return getRequest(`/api/documents/${id}/companion`, params, config);
}

/**
 * Generate Study & Exam Studio content across all or selected documents
 * @param {object} payload
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function generateStudyStudio(payload, config = {}) {
  return postRequest("/api/documents/studio/generate", payload, config);
}

/**
 * Fetch saved Study & Exam Studio artifact history
 * @param {object} [params={}]
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function fetchStudyStudioHistory(params = {}, config = {}) {
  return getRequest("/api/documents/studio/history", params, config);
}

/**
 * Delete a saved Study & Exam Studio artifact by ID
 * @param {string} id
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function deleteStudyStudioArtifact(id, config = {}) {
  return deleteRequest(`/api/documents/studio/history/${id}`, config);
}

/**
 * Get authenticated PDF streaming proxy URL for a document
 * @param {string} id - Document ID
 * @returns {string}
 */
export function getDocumentPdfStreamUrl(id) {
  return `${API_BASE_URL}/api/rag/documents/${id}/preview-stream`;
}

/**
 * Fetch saved document groups for multi-PDF querying
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function fetchDocumentGroups(config = {}) {
  return getRequest("/api/rag/groups", {}, config);
}

/**
 * Create a new saved document group
 * @param {{ name: string, documentIds: string[] }} payload
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function createDocumentGroup(payload, config = {}) {
  return postRequest("/api/rag/groups", payload, config);
}

/**
 * Delete a saved document group
 * @param {string} groupId
 * @param {object} [config={}]
 * @returns {Promise<any>}
 */
export async function deleteDocumentGroup(groupId, config = {}) {
  return deleteRequest(`/api/rag/groups/${groupId}`, config);
}

// Aliases for compatibility
export const getDocuments = fetchDocuments;

export const documentsApi = {
  fetchDocuments,
  getDocuments,
  uploadDocument,
  deleteDocument,
  expandVectorTier,
  fetchDocumentSuggestions,
  fetchDocumentTree,
  fetchDocumentCompanion,
  generateStudyStudio,
  fetchStudyStudioHistory,
  deleteStudyStudioArtifact,
  getDocumentPdfStreamUrl,
  fetchDocumentGroups,
  createDocumentGroup,
  deleteDocumentGroup,
};

export const ragApi = documentsApi;
export default documentsApi;
