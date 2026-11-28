import mongoose from "mongoose";
import Document from "../rag/documents.model.js";

export const PLAN_LIMITS = {
  free: {
    label: "Standard Plan",
    maxStorageBytes: 50 * 1024 * 1024, // 50 MB
    maxDocuments: 5,
    monthlyTokenLimit: 50000, // 50k tokens / month
  },
  pro: {
    label: "Pro Researcher",
    maxStorageBytes: 500 * 1024 * 1024, // 500 MB
    maxDocuments: 50,
    monthlyTokenLimit: 500000, // 500k tokens / month
  },
  enterprise: {
    label: "Enterprise Lab",
    maxStorageBytes: 2 * 1024 * 1024 * 1024, // 2 GB
    maxDocuments: 250,
    monthlyTokenLimit: 2000000, // 2M tokens / month
  },
};

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const calcPercent = (used, limit) => {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 1000) / 10);
};

/**
 * Computes live plan quota status for a user, automatically resetting
 * monthly token usage if 30 days have elapsed since billingCycleStart.
 *
 * @param {Object|string|mongoose.Types.ObjectId} userOrId
 * @returns {Promise<{
 *   plan: string,
 *   planLabel: string,
 *   storage: { usedBytes: number, limitBytes: number, percent: number },
 *   documents: { used: number, limit: number, percent: number },
 *   tokens: { used: number, limit: number, percent: number, resetsAt: Date }
 * }>}
 */
export async function getUserQuotaStatus(userOrId) {
  let user = userOrId;
  const User = mongoose.models.User;

  if ((!user || typeof user !== "object" || !user._id || user.plan === undefined) && User) {
    const id = user?._id || user;
    if (id && mongoose.Types.ObjectId.isValid(id)) {
      user = await User.findById(id).select("plan usage");
    }
  }

  const userId = user?._id;
  const planKey = user?.plan && PLAN_LIMITS[user.plan] ? user.plan : "free";
  const limits = PLAN_LIMITS[planKey];

  const cycleStart = user?.usage?.billingCycleStart
    ? new Date(user.usage.billingCycleStart)
    : new Date();

  const now = Date.now();
  let tokensUsed = Number(user?.usage?.tokensUsedThisMonth || 0);
  let resetsAt = new Date(cycleStart.getTime() + THIRTY_DAYS_MS);

  // Auto-reset token counter if 30 days have elapsed
  if (now - cycleStart.getTime() >= THIRTY_DAYS_MS) {
    tokensUsed = 0;
    const newCycleStart = new Date(now);
    resetsAt = new Date(now + THIRTY_DAYS_MS);

    if (userId) {
      await User.updateOne(
        { _id: userId },
        {
          $set: {
            "usage.tokensUsedThisMonth": 0,
            "usage.billingCycleStart": newCycleStart,
          },
        },
      ).catch(() => {});
    }

    if (user && user.usage) {
      user.usage.tokensUsedThisMonth = 0;
      user.usage.billingCycleStart = newCycleStart;
    }
  }

  // Exact storage and document count from Document collection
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

  return {
    plan: planKey,
    planLabel: limits.label,
    storage: {
      usedBytes: storageUsedBytes,
      limitBytes: limits.maxStorageBytes,
      percent: calcPercent(storageUsedBytes, limits.maxStorageBytes),
    },
    documents: {
      used: documentsCount,
      limit: limits.maxDocuments,
      percent: calcPercent(documentsCount, limits.maxDocuments),
    },
    tokens: {
      used: tokensUsed,
      limit: limits.monthlyTokenLimit,
      percent: calcPercent(tokensUsed, limits.monthlyTokenLimit),
      resetsAt,
    },
  };
}
