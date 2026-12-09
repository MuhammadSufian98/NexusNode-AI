import fs from "fs/promises";
import path from "path";
import User from "../auth/auth.model.js";
import Document from "../rag/documents.model.js";
import DocumentChunk from "../rag/documentChunks.model.js";
import { cleanExtractedText } from "../utils/textCleaner.js";
import DocumentTree from "../models/DocumentTree.js";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";
import {
  encryptSecret,
  decryptSecret,
  maskSecret,
} from "../utils/cryptoVault.js";
import { encryptApiKey, maskApiKey } from "../utils/keyVault.js";
import {
  VALID_BYOK_PROVIDERS,
  getProviderModelsMap,
  resolveProviderModel,
  validateProviderApiKey,
} from "../utils/byokRouter.js";
import { computeByokWindowStats, formatByokSummary } from "../utils/sanitizeUser.js";
import cloudinary from "../utils/cloudinary.js";
import { getLocalEmbeddingsBatch } from "../utils/localEmbedding.js";
import { logger } from "../utils/logger.js";

// GET /api/settings/config
export const getSettingsConfig = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select("byok customLlmConfig generalPreferences")
      .lean();

    const byokSummary = computeByokWindowStats(user?.byok);
    const openAiConfigured =
      (byokSummary.provider === "openai" && Boolean(byokSummary.keyHint)) ||
      Boolean(user?.customLlmConfig?.openaiKey);
    const geminiConfigured =
      (byokSummary.provider === "gemini" && Boolean(byokSummary.keyHint)) ||
      Boolean(user?.customLlmConfig?.geminiKey);

    return res.status(200).json({
      success: true,
      byok: byokSummary,
      providers: getProviderModelsMap(),
      data: {
        provider: byokSummary.provider || user?.customLlmConfig?.preferredProvider || "groq",
        model: byokSummary.model || null,
        useCustomKeys: byokSummary.enabled || Boolean(user?.customLlmConfig?.useCustomKeys),
        keyHint: byokSummary.keyHint || "",
        byok: byokSummary,
        providers: getProviderModelsMap(),
        openai: {
          configured: openAiConfigured,
          maskedKey:
            byokSummary.provider === "openai" && byokSummary.keyHint
              ? byokSummary.keyHint
              : user?.customLlmConfig?.openaiKey
                ? maskSecret(decryptSecret(user.customLlmConfig.openaiKey))
                : "",
        },
        gemini: {
          configured: geminiConfigured,
          maskedKey:
            byokSummary.provider === "gemini" && byokSummary.keyHint
              ? byokSummary.keyHint
              : user?.customLlmConfig?.geminiKey
                ? maskSecret(decryptSecret(user.customLlmConfig.geminiKey))
                : "",
        },
        general: user?.generalPreferences || {
          theme: "light",
          language: "en",
        },
      },
    });
  } catch (error) {
    logger.error("settings_get_config_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to load settings configuration." });
  }
};

const neuralKeyBadRequest = (res, userId, reason, details = {}) => {
  logger.warn("settings_update_neural_key_400", {
    userId: String(userId || ""),
    reason,
    ...details,
  });
  console.warn(`[PUT /api/settings/neural-keys] 400 Bad Request: ${reason}`, details);
  return res.status(400).json({ success: false, message: reason });
};

// PUT /api/settings/neural-keys
export const updateNeuralKey = async (req, res) => {
  try {
    const { provider, apiKey, model, useCustomKeys, enabled } = req.body || {};
    const userId = req.user._id;

    if (!VALID_BYOK_PROVIDERS.includes(provider)) {
      return neuralKeyBadRequest(
        res,
        userId,
        `Invalid provider '${provider}'. Must be one of: ${VALID_BYOK_PROVIDERS.join(", ")}.`,
        { provider },
      );
    }

    const toggleValue = enabled !== undefined ? enabled : useCustomKeys;
    if (toggleValue !== undefined && typeof toggleValue !== "boolean") {
      return neuralKeyBadRequest(
        res,
        userId,
        "useCustomKeys/enabled must be a boolean.",
        { provider },
      );
    }

    if (apiKey !== undefined && typeof apiKey !== "string") {
      return neuralKeyBadRequest(res, userId, "apiKey must be a string.", { provider });
    }

    if (model !== undefined && model !== null && typeof model !== "string") {
      return neuralKeyBadRequest(res, userId, "model must be a string.", { provider });
    }

    const nextEnabled = toggleValue !== undefined ? toggleValue : true;
    const trimmedKey = typeof apiKey === "string" ? apiKey.trim() : "";
    const resolvedModel = resolveProviderModel(provider, model);

    const updateFields = {
      "byok.enabled": nextEnabled,
      "byok.provider": provider,
      "byok.model": resolvedModel,
      "customLlmConfig.useCustomKeys": nextEnabled,
    };

    if (provider === "openai" || provider === "gemini") {
      updateFields["customLlmConfig.preferredProvider"] = provider;
    }

    if (trimmedKey) {
      const validation = await validateProviderApiKey(provider, trimmedKey, resolvedModel);
      if (!validation.valid) {
        return neuralKeyBadRequest(res, userId, validation.message, {
          provider,
          model: resolvedModel,
        });
      }

      const { encryptedKey, iv, authTag } = encryptApiKey(trimmedKey);
      const keyHint = maskApiKey(trimmedKey);

      updateFields["byok.encryptedKey"] = encryptedKey;
      updateFields["byok.iv"] = iv;
      updateFields["byok.authTag"] = authTag;
      updateFields["byok.keyHint"] = keyHint;

      if (provider === "openai") {
        updateFields["customLlmConfig.openaiKey"] = encryptSecret(trimmedKey);
      } else if (provider === "gemini") {
        updateFields["customLlmConfig.geminiKey"] = encryptSecret(trimmedKey);
      }
    } else if (nextEnabled) {
      const existingUser = await User.findById(userId)
        .select("+byok.encryptedKey byok.provider customLlmConfig")
        .lean();
      const hasSavedByokKey = Boolean(existingUser?.byok?.encryptedKey);
      const hasSavedLegacyKey =
        (provider === "openai" && Boolean(existingUser?.customLlmConfig?.openaiKey)) ||
        (provider === "gemini" && Boolean(existingUser?.customLlmConfig?.geminiKey));

      if (!hasSavedByokKey && !hasSavedLegacyKey) {
        return neuralKeyBadRequest(
          res,
          userId,
          "API key is required to enable BYOK for this provider.",
          { provider },
        );
      }
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $set: updateFields },
      { new: true },
    )
      .select("byok")
      .lean();

    const byokSummary = computeByokWindowStats(updatedUser?.byok);

    return res.status(200).json({
      success: true,
      message: `${provider.toUpperCase()} key verified and securely stored in vault.`,
      maskedKey: byokSummary.keyHint || undefined,
      byok: byokSummary,
      providers: getProviderModelsMap(),
    });
  } catch (error) {
    logger.error("settings_update_neural_key_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to update neural key." });
  }
};

// DELETE /api/settings/vault/chat-history
export const purgeChatHistory = async (req, res) => {
  try {
    const userId = req.user._id;
    const conversations = await Conversation.find({ userId }).select("_id");
    const conversationIds = conversations.map((c) => c._id);

    await Message.deleteMany({ conversationId: { $in: conversationIds } });
    await Conversation.deleteMany({ userId });

    return res.status(200).json({
      success: true,
      message: "Chat logs and session traces purged successfully.",
    });
  } catch (error) {
    logger.error("settings_purge_chat_history_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to purge chat history." });
  }
};

// POST /api/settings/vault/reindex
export const reindexWorkspaceAssets = async (req, res) => {
  try {
    const userId = req.user._id;
    const chunks = await DocumentChunk.find({ userId }).select("_id text").lean();
    const validChunks = chunks.filter((c) => typeof c.text === "string" && c.text.trim());

    let reindexedCount = 0;
    const BATCH_SIZE = 32;

    for (let i = 0; i < validChunks.length; i += BATCH_SIZE) {
      const batch = validChunks.slice(i, i + BATCH_SIZE);
      const cleanedTexts = batch.map((c) => cleanExtractedText(c.text.normalize("NFKC")) || c.text);
      const embeddings = await getLocalEmbeddingsBatch(cleanedTexts, 16);

      const bulkOps = batch.map((chunk, idx) => ({
        updateOne: {
          filter: { _id: chunk._id, userId },
          update: {
            $set: {
              text: cleanedTexts[idx],
              embedding: embeddings[idx],
            },
          },
        },
      }));

      if (bulkOps.length > 0) {
        await DocumentChunk.bulkWrite(bulkOps, { ordered: false });
        reindexedCount += bulkOps.length;
      }
    }

    // Also clean existing suggestedQuestions on user's documents
    const userDocs = await Document.find({ userId }).select("_id suggestedQuestions").lean();
    const docBulkOps = userDocs
      .filter((d) => Array.isArray(d.suggestedQuestions) && d.suggestedQuestions.length > 0)
      .map((d) => ({
        updateOne: {
          filter: { _id: d._id, userId },
          update: {
            $set: {
              suggestedQuestions: d.suggestedQuestions
                .map((q) => cleanExtractedText(String(q || "").normalize("NFKC")))
                .filter(Boolean),
            },
          },
        },
      }));
    if (docBulkOps.length > 0) {
      await Document.bulkWrite(docBulkOps, { ordered: false });
    }

    return res.status(200).json({
      success: true,
      message: `Re-indexing complete. ${reindexedCount} vectors refreshed.`,
    });
  } catch (error) {
    logger.error("settings_reindex_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to reindex workspace assets." });
  }
};

// DELETE /api/settings/vault/purge-all
export const purgeAllVaultData = async (req, res) => {
  try {
    const userId = req.user._id;
    const [conversations, documents] = await Promise.all([
      Conversation.find({ userId }).select("_id").lean(),
      Document.find({ userId }).select("cloudinaryPublicId publicId").lean(),
    ]);
    const conversationIds = conversations.map((c) => c._id);

    await Promise.allSettled([
      ...documents
        .map((d) => d.cloudinaryPublicId || d.publicId)
        .filter(Boolean)
        .map((publicId) =>
          cloudinary.uploader.destroy(publicId, { resource_type: "raw" }),
        ),
      ...documents.map((d) =>
        fs.unlink(path.resolve(process.cwd(), "uploads", "pdfs", `${String(d._id)}.pdf`)).catch(() => {}),
      ),
    ]);

    await Promise.all([
      DocumentChunk.deleteMany({ userId }),
      Document.deleteMany({ userId }),
      DocumentTree.deleteMany({ userId }),
      Message.deleteMany({ conversationId: { $in: conversationIds } }),
      Conversation.deleteMany({ userId }),
    ]);

    return res.status(200).json({
      success: true,
      message:
        "Total database purge complete. All vectors and documents removed.",
    });
  } catch (error) {
    logger.error("settings_purge_all_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to purge vault data." });
  }
};

// GET /api/settings/byok
export const getByokSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("byok").lean();
    const summary = formatByokSummary(user?.byok);

    return res.status(200).json({
      success: true,
      ...summary,
      providers: getProviderModelsMap(),
    });
  } catch (error) {
    logger.error("settings_get_byok_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to load BYOK settings." });
  }
};

// POST /api/settings/byok
export const saveByokSettings = async (req, res) => {
  try {
    const { provider, apiKey, model, enabled = true } = req.body || {};

    if (!VALID_BYOK_PROVIDERS.includes(provider)) {
      return res.status(400).json({
        success: false,
        message: `Invalid provider. Must be one of: ${VALID_BYOK_PROVIDERS.join(", ")}.`,
      });
    }

    if (typeof apiKey !== "string" || !apiKey.trim()) {
      return res.status(400).json({
        success: false,
        message: "A valid API key is required.",
      });
    }

    const trimmedKey = apiKey.trim();
    const resolvedModel = resolveProviderModel(provider, model);

    const validation = await validateProviderApiKey(provider, trimmedKey, resolvedModel);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
      });
    }

    const { encryptedKey, iv, authTag } = encryptApiKey(trimmedKey);
    const keyHint = maskApiKey(trimmedKey);

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          "byok.enabled": Boolean(enabled),
          "byok.provider": provider,
          "byok.model": resolvedModel,
          "byok.keyHint": keyHint,
          "byok.encryptedKey": encryptedKey,
          "byok.iv": iv,
          "byok.authTag": authTag,
        },
      },
      { new: true },
    )
      .select("byok")
      .lean();

    const summary = formatByokSummary(updatedUser?.byok);
    return res.status(200).json({
      success: true,
      message: "API key verified and encrypted in vault.",
      ...summary,
      providers: getProviderModelsMap(),
    });
  } catch (error) {
    logger.error("settings_save_byok_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to save BYOK configuration." });
  }
};

// PATCH /api/settings/byok
export const updateByokSettings = async (req, res) => {
  try {
    const { enabled, model } = req.body || {};

    const user = await User.findById(req.user._id)
      .select("+byok.encryptedKey byok")
      .lean();

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const hasSavedKey = Boolean(user?.byok?.encryptedKey && user?.byok?.provider);

    if (enabled === true && !hasSavedKey) {
      return res.status(400).json({
        success: false,
        message: "Cannot enable BYOK without a saved API key. Please add your key first.",
      });
    }

    const updateFields = {};
    if (typeof enabled === "boolean") {
      updateFields["byok.enabled"] = enabled;
    }
    if (typeof model === "string" && model.trim()) {
      updateFields["byok.model"] = model.trim();
    }

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide enabled (boolean) or model (string) to update.",
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updateFields },
      { new: true },
    )
      .select("byok")
      .lean();

    const summary = formatByokSummary(updatedUser?.byok);
    return res.status(200).json({
      success: true,
      ...summary,
      providers: getProviderModelsMap(),
    });
  } catch (error) {
    logger.error("settings_update_byok_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to update BYOK settings." });
  }
};

// DELETE /api/settings/byok
export const deleteByokSettings = async (req, res) => {
  try {
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          "byok.enabled": false,
          "byok.provider": null,
          "byok.model": null,
          "byok.keyHint": null,
          "byok.encryptedKey": null,
          "byok.iv": null,
          "byok.authTag": null,
          "byok.rateLimitSnapshot": {
            remainingTokens: null,
            limitTokens: null,
            resetTokens: null,
            updatedAt: null,
          },
        },
      },
      { new: true },
    )
      .select("byok")
      .lean();

    const summary = formatByokSummary(updatedUser?.byok);
    return res.status(200).json({
      success: true,
      message: "BYOK key removed from vault.",
      ...summary,
      providers: getProviderModelsMap(),
    });
  } catch (error) {
    logger.error("settings_delete_byok_failed", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to delete BYOK key." });
  }
};
