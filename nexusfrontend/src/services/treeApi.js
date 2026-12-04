import { getRequest, postRequest } from "@/lib/httpClient";

/**
 * Fetch IDs of documents that already have a generated knowledge tree
 */
export async function getGeneratedTreeIds(config = {}) {
  return getRequest("/api/tree/ids", {}, config);
}

/**
 * Build or retrieve the hierarchical knowledge tree for a single document
 * @param {string} documentId
 */
export async function buildDocumentTree(documentId, config = {}) {
  return postRequest(`/api/tree/${documentId}`, {}, config);
}

/**
 * Build or retrieve the global cross-document master tree
 */
export async function buildGlobalMasterTree(config = {}) {
  return postRequest("/api/tree/global", {}, config);
}

export const treeApi = {
  getGeneratedTreeIds,
  buildDocumentTree,
  buildGlobalMasterTree,
};

export default treeApi;
