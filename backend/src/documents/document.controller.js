import mongoose from "mongoose";
import User, { getUserQuotaStatus } from "../auth/auth.model.js";
import { resolveUserByokCredentials, recordByokUsage } from "../utils/byokRouter.js";
import { auditClaims as runClaimAudit } from "../rag/claimAuditorService.js";
import { buildDocumentTree } from "../rag/documentTreeBuilder.js";
import Document from "../rag/documents.model.js";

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
 * POST /api/documents/audit-claims
 * Decomposes submitted text into atomic factual claims, retrieves hybrid evidence
 * scoped to the authenticated user's documents, and returns NLI entailment verdicts.
 */
export const auditDocumentClaims = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    const { text, documentIds } = req.body || {};

    if (typeof text !== "string" || text.trim().length === 0) {
      return res.status(400).json({
        error: "text must be a non-empty string.",
        message: "text must be a non-empty string.",
      });
    }

    if (text.trim().length > 4000) {
      return res.status(400).json({
        error: "text exceeds maximum allowed length of 4000 characters.",
        message: "text exceeds maximum allowed length of 4000 characters.",
      });
    }

    // Validate optional documentIds and enforce strict user ownership
    let scopedDocumentIds = [];
    if (documentIds !== undefined) {
      if (!Array.isArray(documentIds)) {
        return res.status(400).json({
          error: "documentIds must be an array of document IDs.",
          message: "documentIds must be an array of document IDs.",
        });
      }
      if (documentIds.length > 0) {
        const validObjIds = documentIds
          .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
          .map((id) => new mongoose.Types.ObjectId(id));

        if (validObjIds.length === 0) {
          return res.status(400).json({
            error: "No valid document IDs provided.",
            message: "No valid document IDs provided.",
          });
        }

        const ownedDocs = await Document.find({
          _id: { $in: validObjIds },
          userId,
        })
          .select("_id")
          .lean();

        if (!ownedDocs || ownedDocs.length === 0) {
          return res.status(404).json({
            error: "No matching documents found for this user.",
            message: "No matching documents found for this user.",
          });
        }

        scopedDocumentIds = ownedDocs.map((d) => String(d._id));
      }
    }

    // Enforce daily AI token quota
    const userRecord = await User.findById(userId).select(
      "byok customLlmConfig plan planTier limits features tokensUsedToday webSearchesUsedToday dailyUsageDate usage",
    );

    const byokCreds = await resolveUserByokCredentials(userId);
    const useCustomKeys = userRecord?.customLlmConfig?.useCustomKeys;
    const provider = userRecord?.customLlmConfig?.preferredProvider;
    const hasLegacyCustomKey = Boolean(
      useCustomKeys &&
        ((provider === "openai" && userRecord?.customLlmConfig?.openaiKey) ||
          (provider === "gemini" && userRecord?.customLlmConfig?.geminiKey)),
    );
    const hasCustomKey = Boolean(byokCreds) || hasLegacyCustomKey;

    const quota = await getUserQuotaStatus(userRecord);
    if (!hasCustomKey && userRecord?.planTier !== "unlimited") {
      const dailyLimit = Number(userRecord?.limits?.dailyTokenLimit || 0);
      if (dailyLimit > 0 && quota.tokens.used >= dailyLimit) {
        return res.status(429).json({
          error: "DAILY_TOKEN_LIMIT_REACHED",
          message: "You have used all your daily platform tokens.",
          quotaResetAt: quota?.tokens?.resetsAt
            ? new Date(quota.tokens.resetsAt).toISOString()
            : null,
          tokensUsedToday: quota.tokens.used,
          dailyLimit,
          quota,
        });
      }
    }

    const result = await runClaimAudit({
      text,
      userId,
      documentIds: scopedDocumentIds,
    });

    // Record actual LLM token usage server-side (never client-controlled)
    const tokensUsed = Number(result?.tokensUsed || 0);
    if (byokCreds && tokensUsed > 0) {
      await recordByokUsage(userId, { totalTokens: tokensUsed });
    } else if (!hasCustomKey && !userRecord?.byok?.enabled && tokensUsed > 0) {
      await User.updateOne(
        { _id: userId },
        {
          $inc: {
            tokensUsedToday: tokensUsed,
            "usage.tokensUsedThisMonth": tokensUsed,
          },
        },
      );
    }

    return res.status(200).json({
      trustScore: result.trustScore,
      summary: result.summary,
      claims: result.claims,
      latencyMs: result.latencyMs,
    });
  } catch (err) {
    if (err.statusCode === 400 || err.statusCode === 403 || err.statusCode === 404) {
      return res.status(err.statusCode).json({
        error: err.message,
        message: err.message,
      });
    }
    return next(err);
  }
};
