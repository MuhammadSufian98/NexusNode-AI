// Default verified fallback Groq production chat models
export const DEFAULT_GROQ_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "mixtral-8x7b-32768",
  "gemma2-9b-it",
];

const GROQ_REQUEST_TIMEOUT_MS = Number(process.env.GROQ_TIMEOUT_MS) || 30000;
const TRANSIENT_MAX_RETRIES = 2;

let cachedWorkingModel = null;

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

const isTransientRateOrServerError = (error) => {
  const status = Number(error?.status || error?.statusCode || error?.error?.status || 0);
  const code = String(error?.error?.code || error?.code || "").toLowerCase();
  return (
    status === 429 ||
    (status >= 500 && status < 600) ||
    code === "rate_limit_exceeded" ||
    code === "etimedout" ||
    code === "econnreset" ||
    error?.name === "APIConnectionTimeoutError" ||
    error?.name === "AbortError"
  );
};

/**
 * Parses and returns the ordered Groq model fallback hierarchy from environment,
 * defaulting to verified production models if unspecified.
 */
export const getGroqModelCascade = () => {
  if (process.env.GROQ_MODELS) {
    const parsed = process.env.GROQ_MODELS.split(",")
      .map((m) => m.trim())
      .filter(Boolean);
    if (parsed.length > 0) {
      return parsed;
    }
  }
  return [...DEFAULT_GROQ_MODELS];
};

/**
 * Dynamically queries Groq API for currently active chat completion models.
 * Filters out non-chat, audio, embedding, and terms-gated models.
 * Returns an ordered array of valid candidate model IDs.
 */
export async function getLiveAvailableModels(groqClient) {
  try {
    const response = await groqClient.models.list({
      timeout: GROQ_REQUEST_TIMEOUT_MS,
    });
    const models = response.data || [];

    const nonGatedChatModels = models.filter((m) => {
      if (m.active === false) return false;
      const id = String(m.id || "").toLowerCase();
      return (
        !id.includes("whisper") &&
        !id.includes("guard") &&
        !id.includes("orpheus") &&
        !id.includes("embed") &&
        !id.includes("vision")
      );
    });

    if (nonGatedChatModels.length === 0) return [];

    const primaryCandidates = nonGatedChatModels.filter((m) => {
      const id = String(m.id || "").toLowerCase();
      const owner = String(m.owned_by || "").toLowerCase();

      const isAllowedOwner =
        owner.includes("meta-llama") ||
        owner.includes("meta") ||
        owner.includes("mistralai") ||
        owner.includes("mistral") ||
        owner.includes("google") ||
        id.startsWith("meta-llama/") ||
        id.startsWith("mistralai/") ||
        id.startsWith("google/");

      const hasChatTag = /(-versatile|-instant|-it|-instruct)$/i.test(m.id);
      return isAllowedOwner && hasChatTag;
    });

    if (primaryCandidates.length > 0) {
      console.log(
        `[Groq Auto-Discovery] Found primary chat candidates: ${primaryCandidates.map((m) => m.id).join(", ")}`,
      );
    }

    const secondaryCandidates = nonGatedChatModels
      .filter((m) => {
        const id = String(m.id || "").toLowerCase();
        return (
          id.includes("gpt-oss") ||
          id.includes("llama") ||
          id.includes("qwen") ||
          id.includes("allam")
        );
      })
      .sort((a, b) => {
        if (a.id.includes("120b")) return -1;
        if (b.id.includes("120b")) return 1;
        if (a.id.includes("20b")) return -1;
        if (b.id.includes("20b")) return 1;
        return 0;
      });

    return Array.from(
      new Set([
        ...primaryCandidates.map((m) => m.id),
        ...secondaryCandidates.map((m) => m.id),
      ]),
    );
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
 * Executes a single model call with bounded exponential backoff on 429 / 5xx transient errors
 * and an explicit request timeout.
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
      if (isTransientRateOrServerError(error) && attempt < TRANSIENT_MAX_RETRIES) {
        attempt += 1;
        const backoffMs = 400 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 200);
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

/**
 * Shared resilient execution engine for both unary completions and SSE streams.
 * Handles explicit timeouts, 429/5xx exponential backoff retries, and model fallback cascades.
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
    new Set([cachedWorkingModel, params.model, ...configuredCascade].filter(Boolean)),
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
      if (isModelCompatibilityError(error) || isTransientRateOrServerError(error)) {
        console.warn(
          `[${label}] Model '${candidateModel}' failed (${error?.error?.code || error?.status || "error"}). Attempting fallback...`,
        );
        continue;
      }
      throw error;
    }
  }

  console.warn(`[${label}] All static fallbacks failed. Querying Groq Live Catalog...`);
  const liveModels = await getLiveAvailableModels(groqClient);

  for (const liveModel of liveModels) {
    if (candidates.includes(liveModel)) continue;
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
      console.warn(
        `[${label}] Live candidate '${liveModel}' failed (${liveErr?.error?.message || liveErr?.message || "error"}). Trying next...`,
      );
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
