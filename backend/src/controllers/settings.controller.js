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
import cloudinary from "../utils/cloudinary.js";
import { getLocalEmbeddingsBatch } from "../utils/localEmbedding.js";
import { logger } from "../utils/logger.js";

// GET /api/settings/config
export const getSettingsConfig = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select(
      "customLlmConfig generalPreferences",
    );

    const openAiConfigured = !!user?.customLlmConfig?.openaiKey;
    const geminiConfigured = !!user?.customLlmConfig?.geminiKey;

    return res.status(200).json({
      success: true,
      data: {
        provider: user?.customLlmConfig?.preferredProvider || "openai",
        useCustomKeys: user?.customLlmConfig?.useCustomKeys || false,
        openai: {
          configured: openAiConfigured,
          maskedKey: openAiConfigured
            ? maskSecret(decryptSecret(user.customLlmConfig.openaiKey))
            : "",
        },
        gemini: {
          configured: geminiConfigured,
          maskedKey: geminiConfigured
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

// PUT /api/settings/neural-keys
export const updateNeuralKey = async (req, res) => {
  try {
    const { provider, apiKey, useCustomKeys } = req.body || {};
    const userId = req.user._id;

    if (!["openai", "gemini"].includes(provider)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid provider specified." });
    }

    if (useCustomKeys !== undefined && typeof useCustomKeys !== "boolean") {
      return res
        .status(400)
        .json({ success: false, message: "useCustomKeys must be a boolean." });
    }

    if (apiKey !== undefined && typeof apiKey !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "apiKey must be a string." });
    }

    const updateFields = {
      "customLlmConfig.preferredProvider": provider,
      "customLlmConfig.useCustomKeys":
        useCustomKeys !== undefined ? useCustomKeys : true,
    };

    if (apiKey && apiKey.trim()) {
      const encryptedKey = encryptSecret(apiKey.trim());
      if (provider === "openai") {
        updateFields["customLlmConfig.openaiKey"] = encryptedKey;
      } else {
        updateFields["customLlmConfig.geminiKey"] = encryptedKey;
      }
    }

    await User.findByIdAndUpdate(userId, { $set: updateFields }, { new: true });

    return res.status(200).json({
      success: true,
      message: `${provider === "openai" ? "OpenAI" : "Gemini"} key securely stored in vault.`,
      maskedKey: apiKey && apiKey.trim() ? maskSecret(apiKey.trim()) : undefined,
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
