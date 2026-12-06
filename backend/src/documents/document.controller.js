import { buildDocumentTree } from "../rag/documentTreeBuilder.js";
import { generateDocumentBrief } from "../rag/studyCompanionService.js";
import {
  generateStudyStudioContent,
  listStudyStudioHistory,
  deleteStudyStudioArtifact,
  resolveEffectiveStudioRole,
} from "../rag/studyStudioService.js";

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

/**
 * GET /api/documents/:id/companion-brief
 * Returns a role-adaptive companion brief (?role=student|teacher|researcher|demo&refresh=true).
 */
export const getCompanionBrief = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user?._id;
    const role = req.query?.role;
    const forceRefresh = req.query?.refresh === "true";
    const brief = await generateDocumentBrief(id, userId, { role, forceRefresh });
    return res.status(200).json(brief);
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

/**
 * POST /api/documents/studio/generate & POST /api/documents/study-studio
 * Generates role-targeted exams, flashcards, practice quizzes, concept guides, or research syntheses.
 */
export const generateStudioController = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    const {
      role = "student",
      mode,
      artifactType,
      documentId,
      documentIds,
      useAllDocuments = false,
      difficulty = "mixed",
      questionTypes = ["mcq", "short_answer"],
      count = 8,
      topic = "",
      forceRefresh = false,
    } = req.body || {};

    const resolvedDocIds =
      Array.isArray(documentIds) && documentIds.length > 0
        ? documentIds
        : documentId
          ? [documentId]
          : [];

    const effectiveRole = resolveEffectiveStudioRole(req.user, role);

    const result = await generateStudyStudioContent({
      user: req.user,
      userId,
      role: effectiveRole,
      mode: mode || artifactType,
      documentIds: resolvedDocIds,
      useAllDocuments,
      difficulty,
      questionTypes,
      count,
      topic,
      forceRefresh: Boolean(forceRefresh),
    });
    return res.status(200).json(result);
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

export const createStudyStudioArtifact = generateStudioController;

/**
 * GET /api/documents/studio/history
 * Returns the authenticated user's saved Study & Exam Studio artifacts.
 */
export const getStudioHistoryController = async (req, res, next) => {
  try {
    const limit = Number(req.query?.limit) || 20;
    const artifacts = await listStudyStudioHistory(req.user, limit);
    return res.status(200).json({ artifacts });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/documents/studio/history/:id
 * Deletes a saved Study & Exam Studio artifact owned by the authenticated user.
 */
export const deleteStudioHistoryController = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    const { id } = req.params;
    const result = await deleteStudyStudioArtifact(id, userId);
    return res.status(200).json(result);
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
