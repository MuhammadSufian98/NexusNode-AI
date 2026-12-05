import mongoose from "mongoose";
import Document from "../rag/documents.model.js";

const calcPercent = (used, limit) => {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 1000) / 10);
};

const getUtcDateKey = (date = new Date()) => date.toISOString().slice(0, 10);

const getNextUtcMidnight = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

const PLAN_TIER_LABELS = {
  standard: "Standard Plan",
  pro: "Pro Researcher",
  unlimited: "Unlimited",
};

/**
 * Computes live quota status directly from the authenticated User's MongoDB
 * `planTier`, `limits`, `features`, and daily usage counters.
 */
export async function getUserQuotaStatus(userOrId) {
  let user = userOrId;
  const User = mongoose.models.User;

  if (
    (!user ||
      typeof user !== "object" ||
      !user._id ||
      user.limits === undefined ||
      user.planTier === undefined) &&
    User
  ) {
    const id = user?._id || user;
    if (id && mongoose.Types.ObjectId.isValid(id)) {
      user = await User.findById(id).select(
        "plan planTier limits features usage tokensUsedToday webSearchesUsedToday dailyUsageDate",
      );
    }
  }

  const userId = user?._id;
  const planTier = user?.planTier || "standard";
  const limits = user?.limits || {};
  const features = user?.features || {};
  const isUnlimited = planTier === "unlimited";

  const now = new Date();
  const todayKey = getUtcDateKey(now);
  const resetsAt = getNextUtcMidnight(now);

  let tokensUsedToday = Number(user?.tokensUsedToday || 0);
  let webSearchesUsedToday = Number(user?.webSearchesUsedToday || 0);

  // Auto-reset daily counters at UTC midnight
  if (user && user.dailyUsageDate !== todayKey) {
    tokensUsedToday = 0;
    webSearchesUsedToday = 0;

    if (userId && User) {
      await User.updateOne(
        { _id: userId },
        {
          $set: {
            tokensUsedToday: 0,
            webSearchesUsedToday: 0,
            dailyUsageDate: todayKey,
          },
        },
      ).catch(() => {});
    }

    user.tokensUsedToday = 0;
    user.webSearchesUsedToday = 0;
    user.dailyUsageDate = todayKey;
  }

  let storageUsedBytes = 0;
  let documentsCount = 0;

  if (userId && mongoose.Types.ObjectId.isValid(userId)) {
    const objectId = new mongoose.Types.ObjectId(userId);
    const [storageAgg, docCount] = await Promise.all([
      Document.aggregate([
        { $match: { userId: objectId } },
        { $group: { _id: null, totalBytes: { $sum: "$fileSize" } } },
      ]).catch(() => []),
      Document.countDocuments({ userId: objectId }).catch(() => 0),
    ]);

    storageUsedBytes = storageAgg[0]?.totalBytes || 0;
    documentsCount = docCount || 0;
  }

  const maxDocuments = Number(limits.maxDocuments || 0);
  const maxDocumentSizeMb = Number(limits.maxDocumentSizeMb || 0);
  const dailyTokenLimit = Number(limits.dailyTokenLimit || 0);
  const totalStorageLimitBytes = maxDocuments * maxDocumentSizeMb * 1024 * 1024;

  return {
    plan: planTier,
    planTier,
    planLabel: PLAN_TIER_LABELS[planTier] || "Standard Plan",
    limits,
    features,
    storage: {
      usedBytes: storageUsedBytes,
      limitBytes: totalStorageLimitBytes,
      percent: isUnlimited ? 0 : calcPercent(storageUsedBytes, totalStorageLimitBytes),
    },
    documents: {
      used: documentsCount,
      limit: maxDocuments,
      percent: isUnlimited ? 0 : calcPercent(documentsCount, maxDocuments),
    },
    tokens: {
      used: tokensUsedToday,
      limit: dailyTokenLimit,
      percent: isUnlimited ? 0 : calcPercent(tokensUsedToday, dailyTokenLimit),
      resetsAt,
    },
    tokensUsedToday,
    webSearchesUsedToday,
  };
}
