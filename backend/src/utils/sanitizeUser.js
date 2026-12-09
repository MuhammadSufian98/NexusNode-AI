export const PROTECTED_ACCOUNT_FIELDS = [
  "tokensUsedToday",
  "webSearchesUsedToday",
  "usage",
  "limits",
  "planTier",
  "plan",
  "features",
  "dailyUsageDate",
  "pwd_hash",
  "email",
  "isVerified",
];

/**
 * Checks req.body and req.query for any forbidden quota, plan, or security fields.
 * Returns the first offending field name or null if clean.
 */
export function findForbiddenAccountField(req, extraFields = []) {
  const forbidden = new Set([...PROTECTED_ACCOUNT_FIELDS, ...extraFields]);
  const body = req?.body && typeof req.body === "object" ? req.body : {};
  const query = req?.query && typeof req.query === "object" ? req.query : {};

  for (const key of Object.keys(body)) {
    if (forbidden.has(key)) return key;
  }
  for (const key of Object.keys(query)) {
    if (forbidden.has(key)) return key;
  }
  return null;
}

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Computes rolling 5h, 24h, and 7d token totals plus active-key metadata for BYOK.
 */
export function computeByokWindowStats(byok) {
  const nowMs = Date.now();
  const cutoff5h = nowMs - FIVE_HOURS_MS;
  const cutoff24h = nowMs - TWENTY_FOUR_HOURS_MS;
  const cutoff7d = nowMs - SEVEN_DAYS_MS;

  let tokens5h = 0;
  let tokens24h = 0;
  let tokens7d = 0;

  const events = Array.isArray(byok?.usageEvents) ? byok.usageEvents : [];
  for (const ev of events) {
    if (!ev) continue;
    const ts = ev.at ? new Date(ev.at).getTime() : NaN;
    if (!Number.isFinite(ts) || ts < cutoff7d) continue;
    const tokens = Math.max(0, Number(ev.tokens || 0));
    tokens7d += tokens;
    if (ts >= cutoff24h) tokens24h += tokens;
    if (ts >= cutoff5h) tokens5h += tokens;
  }

  const snap = byok?.rateLimitSnapshot;
  const hasRateLimit =
    snap &&
    (snap.updatedAt != null ||
      snap.remainingTokens != null ||
      snap.limitTokens != null ||
      snap.resetTokens != null);

  return {
    hasKey: Boolean(byok?.keyHint),
    enabled: Boolean(byok?.enabled && byok?.keyHint),
    provider: byok?.provider || null,
    model: byok?.model || null,
    keyHint: byok?.keyHint || null,
    tokens5h,
    tokens24h,
    tokens7d,
    totalTokens: Number(byok?.stats?.totalTokens || 0),
    totalRequests: Number(byok?.stats?.requests || 0),
    rateLimit: hasRateLimit
      ? {
          remainingTokens: snap.remainingTokens ?? null,
          limitTokens: snap.limitTokens ?? null,
          resetTokens: snap.resetTokens ?? null,
          updatedAt: snap.updatedAt || null,
        }
      : null,
  };
}

export function formatByokSummary(userOrByok) {
  const byok = userOrByok?.byok !== undefined ? userOrByok.byok : userOrByok;
  const stats = byok?.stats || {};
  const windowStats = computeByokWindowStats(byok);
  return {
    ...windowStats,
    stats: {
      requests: Number(stats.requests || 0),
      promptTokens: Number(stats.promptTokens || 0),
      completionTokens: Number(stats.completionTokens || 0),
      totalTokens: Number(stats.totalTokens || 0),
      lastUsedAt: stats.lastUsedAt || null,
    },
  };
}

/**
 * Strips pwd_hash, __v, and internal secret/token fields before returning user JSON.
 */
export function sanitizeUserForClient(userDoc) {
  if (!userDoc) return null;
  const plain =
    typeof userDoc.toObject === "function" ? userDoc.toObject() : { ...userDoc };

  delete plain.pwd_hash;
  delete plain.__v;
  if (plain.customLlmConfig && typeof plain.customLlmConfig === "object") {
    plain.customLlmConfig = {
      preferredProvider: plain.customLlmConfig.preferredProvider || "openai",
      useCustomKeys: Boolean(plain.customLlmConfig.useCustomKeys),
    };
  }
  plain.byok = formatByokSummary(plain.byok);

  return {
    ...plain,
    id: String(plain._id || plain.id || ""),
    showTutorial: plain.showTutorial === true,
  };
}
