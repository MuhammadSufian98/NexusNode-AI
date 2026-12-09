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

  return {
    ...plain,
    id: String(plain._id || plain.id || ""),
    showTutorial: plain.showTutorial === true,
  };
}
