import { buildDocumentTree } from "../rag/documentTreeBuilder.js";

/**
 * GET /api/documents/:id/tree
 * Returns a zero-LLM deterministic structural hierarchy for the requested document.
 */
export const getDocumentTree = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user?._id;
    const forceRefresh = req.query?.refresh === "true";
    const treePayload = await buildDocumentTree(id, userId, { forceRefresh });
    return res.status(200).json(treePayload);
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 400 || err.statusCode === 403) {
      return res.status(err.statusCode).json({
        error: err.message,
        message: err.message,
      });
    }
    return next(err);
  }
};
