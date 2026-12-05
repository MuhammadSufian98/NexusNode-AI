// Default verified fallback Groq production chat models (December 2026)
export const DEFAULT_GROQ_MODELS = [
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
];

const RETIRED_GROQ_MODELS = new Set([
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "mixtral-8x7b-32768",
  "gemma2-9b-it",
]);

const GROQ_REQUEST_TIMEOUT_MS = Number(process.env.GROQ_TIMEOUT_MS) || 30000;
const TRANSIENT_MAX_RETRIES = 2;
const LIVE_MODELS_CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes

let cachedWorkingModel = null;
const deadModels = new Set(RETIRED_GROQ_MODELS);
let liveModelsCache = { models: null, fetchedAt: 0 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sanitizeProviderError = (error, fallbackMessage) => {
  const raw =
    error?.error?.message ||
    error?.message ||
    fallbackMessage ||
    "LLM provider request failed.";
  return String(raw)
    .replace(/gsk_[a-zA-Z0-9_-]+/g, "[REDACTED]")
    .replace(/sk-[a-zA-Z0-9_-]+/g, "[REDACTED]")
    .replace(/AIza[a-zA-Z0-9_-]+/g, "[REDACTED]");
};

const isModelCompatibilityError = (error) => {
  const errorMsg = String(error?.error?.message || error?.message || "");
  const errorCode = String(error?.error?.code || error?.code || "");
  return (
    errorCode === "model_decommissioned" ||
    errorCode === "model_terms_required" ||
    errorCode === "model_not_found" ||
    errorMsg.includes("decommissioned") ||
    errorMsg.includes("does not exist") ||
    errorMsg.includes("no longer supported") ||
    errorMsg.includes("terms acceptance") ||
    errorMsg.includes("do not have access") ||
    error?.status === 400 ||
    error?.status === 404
  );
};

const isRateLimitError = (error) => {
  const status = Number(error?.status || error?.statusCode || error?.error?.status || 0);
  const code = String(error?.error?.code || error?.code || "").toLowerCase();
  return status === 429 || code === "rate_limit_exceeded";
};

const isTransientServerOrNetworkError = (error) => {
  const status = Number(error?.status || error?.statusCode || error?.error?.status || 0);
  const code = String(error?.error?.code || error?.code || "").toLowerCase();
  return (
    (status >= 500 && status < 600) ||
    code === "etimedout" ||
    code === "econnreset" ||
    error?.name === "APIConnectionTimeoutError" ||
    error?.name === "AbortError"
  );
};

/**
 * Parses and returns the ordered Groq model fallback hierarchy from environment,
 * filtering out dead/retired models and defaulting to active December 2026 models.
 */
export const getGroqModelCascade = () => {
  if (process.env.GROQ_MODELS) {
    const parsed = process.env.GROQ_MODELS.split(",")
      .map((m) => m.trim())
      .filter((m) => m && !deadModels.has(m));
    if (parsed.length > 0) {
      return parsed;
    }
  }
  return DEFAULT_GROQ_MODELS.filter((m) => !deadModels.has(m));
};

/**
 * Dynamically queries Groq API for currently active chat completion models.
 * Results are cached for 60 minutes. Excludes whisper, safeguard, prompt-guard,
 * audio, embedding, and vision models.
 */
export async function getLiveAvailableModels(groqClient) {
  const now = Date.now();
  if (
    Array.isArray(liveModelsCache.models) &&
    now - liveModelsCache.fetchedAt < LIVE_MODELS_CACHE_TTL_MS
  ) {
    return liveModelsCache.models.filter((id) => !deadModels.has(id));
  }

  try {
    const response = await groqClient.models.list({
      timeout: GROQ_REQUEST_TIMEOUT_MS,
    });
    const models = response.data || [];

    const nonGatedChatModels = models.filter((m) => {
      if (m.active === false) return false;
      const id = String(m.id || "").toLowerCase();
      if (deadModels.has(m.id) || deadModels.has(id)) return false;
      return (
        !id.includes("whisper") &&
        !id.includes("safeguard") &&
        !id.includes("prompt-guard") &&
        !id.includes("guard") &&
        !id.includes("orpheus") &&
        !id.includes("embed") &&
        !id.includes("vision")
      );
    });

    if (nonGatedChatModels.length === 0) {
      liveModelsCache = { models: [], fetchedAt: now };
      return [];
    }

    const sortedCandidates = nonGatedChatModels
      .filter((m) => {
        const id = String(m.id || "").toLowerCase();
        return (
          id.includes("gpt-oss") ||
          id.includes("qwen") ||
          id.includes("llama") ||
          id.includes("allam")
        );
      })
      .sort((a, b) => {
        if (a.id.includes("20b")) return -1;
        if (b.id.includes("20b")) return 1;
        if (a.id.includes("120b")) return -1;
        if (b.id.includes("120b")) return 1;
        return 0;
      });

    const ids = Array.from(
      new Set([
        ...sortedCandidates.map((m) => m.id),
        ...nonGatedChatModels.map((m) => m.id),
      ]),
    );

    liveModelsCache = { models: ids, fetchedAt: now };
    return ids;
  } catch (err) {
    console.error("[Groq Auto-Discovery] Failed to query live models:", err.message);
    return [];
  }
}

/**
 * Returns the first available chat model from the live catalog.
 */
export async function getLiveAvailableModel(groqClient) {
  const models = await getLiveAvailableModels(groqClient);
  return models[0] || null;
}

/**
 * Executes a single model call. Immediately throws on 429 (for instant <200ms failover)
 * and 400/404 compatibility errors, retrying only transient 5xx/network errors.
 */
async function callModelWithRetry(groqClient, executionParams, model, label) {
  let attempt = 0;
  while (true) {
    try {
      return await groqClient.chat.completions.create(
        {
          ...executionParams,
          model,
        },
        { timeout: GROQ_REQUEST_TIMEOUT_MS },
      );
    } catch (error) {
      if (isRateLimitError(error) || isModelCompatibilityError(error)) {
        throw error;
      }
      if (isTransientServerOrNetworkError(error) && attempt < TRANSIENT_MAX_RETRIES) {
        attempt += 1;
        const backoffMs = 300 * Math.pow(2, attempt - 1);
        console.warn(
          `[${label}] Transient error (${error?.status || error?.code || "timeout"}) on '${model}'. Retrying in ${backoffMs}ms (attempt ${attempt}/${TRANSIENT_MAX_RETRIES})...`,
        );
        await sleep(backoffMs);
        continue;
      }
      throw error;
    }
  }
}

function markModelDead(modelId, label, error) {
  deadModels.add(modelId);
  if (cachedWorkingModel === modelId) {
    cachedWorkingModel = null;
  }
  console.warn(
    `[${label}] Permanently removed unsupported/decommissioned model '${modelId}' (${error?.error?.code || error?.status || "400/404"}).`,
  );
}

/**
 * Shared resilient execution engine for both unary completions and SSE streams.
 * Handles explicit timeouts, instant 429 failover, permanent 400/404 model pruning,
 * and 60-minute cached live catalog discovery.
 */
async function executeWithResilience(groqClient, params, isStream) {
  const label = isStream ? "Groq Resilience Stream" : "Groq Resilience";
  const maxTokens = Number(process.env.GROQ_MAX_TOKENS) || 1024;
  const executionParams = {
    ...params,
    ...(isStream ? { stream: true } : {}),
    max_tokens: params.max_tokens || maxTokens,
    temperature: params.temperature !== undefined ? params.temperature : 0.2,
  };

  const configuredCascade = getGroqModelCascade();
  const candidates = Array.from(
    new Set(
      [params.model, cachedWorkingModel, ...configuredCascade].filter(
        (m) => m && !deadModels.has(m),
      ),
    ),
  );

  let lastError = null;

  for (const candidateModel of candidates) {
    try {
      const result = await callModelWithRetry(
        groqClient,
        executionParams,
        candidateModel,
        label,
      );

      if (cachedWorkingModel !== candidateModel) {
        console.log(`[${label}] Working model established: ${candidateModel}`);
        cachedWorkingModel = candidateModel;
      }
      return result;
    } catch (error) {
      lastError = error;
      if (isModelCompatibilityError(error)) {
        markModelDead(candidateModel, label, error);
        continue;
      }
      if (isRateLimitError(error) || isTransientServerOrNetworkError(error)) {
        console.warn(
          `[${label}] Model '${candidateModel}' hit ${error?.status || error?.code || "limit"}; failing over immediately...`,
        );
        continue;
      }
      throw error;
    }
  }

  console.warn(`[${label}] Static cascade exhausted. Checking cached Groq Live Catalog...`);
  const liveModels = await getLiveAvailableModels(groqClient);

  for (const liveModel of liveModels) {
    if (candidates.includes(liveModel) || deadModels.has(liveModel)) continue;
    try {
      const tokenLimit = liveModel.includes("qwen")
        ? Math.min(executionParams.max_tokens, 1000)
        : executionParams.max_tokens;

      const result = await callModelWithRetry(
        groqClient,
        { ...executionParams, max_tokens: tokenLimit },
        liveModel,
        label,
      );

      console.log(`[${label}] Working live model established: ${liveModel}`);
      cachedWorkingModel = liveModel;
      return result;
    } catch (liveErr) {
      lastError = liveErr;
      if (isModelCompatibilityError(liveErr)) {
        markModelDead(liveModel, label, liveErr);
      } else {
        console.warn(
          `[${label}] Live candidate '${liveModel}' failed (${liveErr?.error?.message || liveErr?.message || "error"}). Trying next...`,
        );
      }
    }
  }

  const cleanError = new Error(
    sanitizeProviderError(
      lastError,
      isStream
        ? "All fallback LLM models failed to stream."
        : "All fallback LLM models failed to respond.",
    ),
  );
  cleanError.status = lastError?.status || 503;
  throw cleanError;
}

/**
 * Resilient wrapper around groq.chat.completions.create
 */
export async function createResilientGroqCompletion(groqClient, params) {
  return executeWithResilience(groqClient, params, false);
}

/**
 * Resilient streaming wrapper around groq.chat.completions.create
 */
export async function createResilientGroqStream(groqClient, params) {
  return executeWithResilience(groqClient, params, true);
}
