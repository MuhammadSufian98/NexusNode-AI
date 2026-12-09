import mongoose from "mongoose";
import Document from "../rag/documents.model.js";
import DocumentChunk from "../rag/documentChunks.model.js";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";
import User, { getUserQuotaStatus } from "../auth/auth.model.js";
import { computeByokWindowStats } from "../utils/sanitizeUser.js";

const formatBytes = (bytes, decimals = 1) => {
  if (!bytes || bytes === 0) return "0 KB";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
};

export const getOverviewStats = async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user._id);

    // 1. Fetch user, documents, total chunks, and conversations in parallel
    const [user, documents, totalPassages, conversations] = await Promise.all([
      User.findById(userId)
        .select("plan planTier limits features tokensUsedToday webSearchesUsedToday dailyUsageDate usage byok")
        .lean(),
      Document.find({ userId })
        .select(
          "_id fileName name fileSize pages totalPageCount indexedPageCount status uploadedAt createdAt",
        )
        .sort({ uploadedAt: -1, createdAt: -1 })
        .lean(),
      DocumentChunk.countDocuments({ userId }),
      Conversation.find({ userId })
        .select("_id title documentId lastMessage updatedAt createdAt")
        .sort({ updatedAt: -1, createdAt: -1 })
        .lean(),
    ]);
    const quota = user ? await getUserQuotaStatus(user) : null;

    // 2. Document Metrics
    const totalDocuments = documents.length;
    const readyDocuments = documents.filter((d) => d.status === "ready").length;
    const processingDocuments = documents.filter(
      (d) => d.status === "processing",
    ).length;
    const failedDocuments = documents.filter((d) => d.status === "failed").length;

    const totalPagesIndexed = documents.reduce((acc, doc) => {
      const p =
        Number(doc.pages || doc.totalPageCount || doc.indexedPageCount || 1) || 1;
      return acc + (doc.status === "ready" ? p : 0);
    }, 0);

    const totalBytes = documents.reduce(
      (acc, doc) => acc + (doc.fileSize || 0),
      0,
    );

    // 3. Conversation & Passage Metrics
    const totalConversations = conversations.length;

    // 4. Grounding Rate & Average Retrieval Score from Recent Assistant Messages
    const convIds = conversations.map((c) => c._id);
    const recentAssistantMessages =
      convIds.length > 0
        ? await Message.find({
            $or: [{ userId }, { conversationId: { $in: convIds } }],
            role: "assistant",
          })
            .sort({ createdAt: -1 })
            .limit(50)
            .lean()
        : [];

    const totalAssistant = recentAssistantMessages.length;
    const groundedCount = recentAssistantMessages.filter(
      (m) => Array.isArray(m.citations) && m.citations.length > 0,
    ).length;

    const citationGroundingRate =
      totalAssistant > 0
        ? Number(((groundedCount / totalAssistant) * 100).toFixed(1))
        : 100;

    const citationScores = [];
    recentAssistantMessages.forEach((msg) => {
      if (Array.isArray(msg.citations)) {
        msg.citations.forEach((cit) => {
          const score = Number(cit.score ?? cit.similarityScore ?? cit.similarity);
          if (!isNaN(score) && score > 0) {
            citationScores.push(score);
          }
        });
      }
    });

    const avgRetrievalScore =
      citationScores.length > 0
        ? Number(
            (
              citationScores.reduce((sum, val) => sum + val, 0) /
              citationScores.length
            ).toFixed(3),
          )
        : 0;

    // 5. Recent Documents (latest 5 with _id, fileName, pages, status, uploadedAt)
    const recentDocuments = documents.slice(0, 5).map((doc) => ({
      _id: doc._id,
      fileName: doc.fileName || doc.name || "Document.pdf",
      pages: Number(doc.pages || doc.totalPageCount || 1) || 1,
      status: doc.status || "ready",
      uploadedAt: doc.uploadedAt || doc.createdAt || new Date(),
    }));

    // 6. Recent Conversations (latest 4 threads with _id, title, documentId, updatedAt)
    const recentConversations = conversations.slice(0, 4).map((conv) => ({
      _id: conv._id,
      title: conv.title || "New Chat Session",
      documentId: conv.documentId?._id
        ? String(conv.documentId._id)
        : String(conv.documentId || ""),
      updatedAt: conv.updatedAt || conv.createdAt || new Date(),
    }));

    // Resume session details for client convenience
    let resumeSession = null;
    if (conversations.length > 0) {
      const topConv = conversations[0];
      resumeSession = {
        conversationId: topConv._id,
        documentId: topConv.documentId,
        title: topConv.title || "Recent Session",
        lastMessage: topConv.lastMessage || "No messages yet",
        updatedAt: topConv.updatedAt,
      };
    }

    const payload = {
      totalDocuments,
      readyDocuments,
      processingDocuments,
      failedDocuments,
      totalPagesIndexed,
      totalPages: totalPagesIndexed,
      totalPassages,
      totalChunks: totalPassages,
      totalConversations,
      citationGroundingRate,
      groundingScore: `${citationGroundingRate}%`,
      avgRetrievalScore,
      recentDocuments,
      recentConversations,
      totalStorageFormatted: formatBytes(totalBytes),
      resumeSession,
      planTier: user?.planTier || "standard",
      limits: user?.limits || {},
      features: user?.features || {},
      tokensUsedToday: quota?.tokensUsedToday ?? Number(user?.tokensUsedToday || 0),
      webSearchesUsedToday: quota?.webSearchesUsedToday ?? Number(user?.webSearchesUsedToday || 0),
      quotaResetAt: quota?.tokens?.resetsAt
        ? new Date(quota.tokens.resetsAt).toISOString()
        : null,
      byok: computeByokWindowStats(user?.byok),
    };

    return res.status(200).json({
      success: true,
      data: payload,
      ...payload,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to retrieve overview statistics.",
    });
  }
};
