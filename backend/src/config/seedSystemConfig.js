import SystemConfig from "../models/SystemConfig.js";
import User from "../auth/auth.model.js";
import { logger } from "../utils/logger.js";

const INITIAL_DEFAULT_CONFIG = {
  configKey: "default_user_limits",
  planTier: "standard",
  limits: {
    dailyTokenLimit: 200000,
    maxDocuments: 25,
    maxDocumentSizeMb: 25,
    maxDocumentGroups: 10,
    maxDailyWebSearches: 20,
    maxMessagesPerConversation: 100,
  },
  features: {
    allowWebFallback: true,
    allowMultiPdfGroups: true,
    allowExport: true,
  },
};

/**
 * Ensures the default SystemConfig document exists in MongoDB and backfills
 * any existing User records missing planTier, limits, or features.
 */
export async function ensureSystemConfigAndBackfillUsers() {
  let cfg = await SystemConfig.findOne({ configKey: "default_user_limits" }).lean();

  if (!cfg) {
    const created = await SystemConfig.create(INITIAL_DEFAULT_CONFIG);
    cfg = created.toObject();
    logger.info("system_config_seeded", { configKey: cfg.configKey });
  }

  const defaultLimits = {
    dailyTokenLimit: cfg.limits.dailyTokenLimit,
    maxDocuments: cfg.limits.maxDocuments,
    maxDocumentSizeMb: cfg.limits.maxDocumentSizeMb,
    maxDocumentGroups: cfg.limits.maxDocumentGroups,
    maxDailyWebSearches: cfg.limits.maxDailyWebSearches,
    maxMessagesPerConversation: cfg.limits.maxMessagesPerConversation,
  };

  const defaultFeatures = {
    allowWebFallback: cfg.features.allowWebFallback,
    allowMultiPdfGroups: cfg.features.allowMultiPdfGroups,
    allowExport: cfg.features.allowExport,
  };

  const backfillResult = await User.updateMany(
    {
      email: { $ne: "demo@gmail.com" },
      planTier: { $ne: "unlimited" },
      $or: [
        { planTier: { $exists: false } },
        { planTier: null },
        { "limits.dailyTokenLimit": { $exists: false } },
        { "limits.dailyTokenLimit": null },
        { "limits.dailyTokenLimit": { $lt: defaultLimits.dailyTokenLimit } },
        { features: { $exists: false } },
        { features: null },
        { "features.allowWebFallback": { $exists: false } },
      ],
    },
    {
      $set: {
        planTier: cfg.planTier,
        limits: defaultLimits,
        features: defaultFeatures,
      },
    },
  );

  if (backfillResult.modifiedCount > 0) {
    logger.info("system_config_users_backfilled", {
      modifiedCount: backfillResult.modifiedCount,
    });
  }

  return cfg;
}

export default ensureSystemConfigAndBackfillUsers;
