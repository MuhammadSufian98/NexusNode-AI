import Groq from "groq-sdk";
import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import User from "../auth/auth.model.js";
import { decryptApiKey } from "./keyVault.js";
import { computeByokWindowStats } from "./sanitizeUser.js";

export const BYOK_PROVIDERS = {
  groq: {
    label: "Groq",
    defaultModel: "openai/gpt-oss-120b",
    models: ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "llama-3.3-70b-versatile"],
  },
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4o", "o3-mini"],
  },
  gemini: {
    label: "Google Gemini",
    defaultModel: "gemini-2.5-flash",
    models: ["gemini-2.5-flash", "gemini-2.5-pro"],
  },
  claude: {
    label: "Anthropic Claude",
    defaultModel: "claude-3-5-haiku-latest",
    models: ["claude-3-5-haiku-latest", "claude-3-7-sonnet-latest"],
  },
};

export const VALID_BYOK_PROVIDERS = Object.keys(BYOK_PROVIDERS);

export function getProviderModelsMap() {
  return Object.fromEntries(
    Object.entries(BYOK_PROVIDERS).map(([key, cfg]) => [key, cfg.models]),
  );
}

export function resolveProviderModel(provider, requestedModel) {
  const cfg = BYOK_PROVIDERS[provider];
  if (!cfg) return null;
  if (requestedModel && typeof requestedModel === "string" && requestedModel.trim()) {
    return requestedModel.trim();
  }
  return cfg.defaultModel;
}

const estimateTokens = (chars) => Math.max(0, Math.ceil((chars || 0) / 4));

const normalizeUsage = (usage, messages, completionText) => {
  const promptChars = (messages || []).reduce((sum, m) => sum + (m.content?.length || 0), 0);
  const completionChars = (completionText || "").length;

  const promptTokens = Number(usage?.promptTokens ?? 0) || estimateTokens(promptChars);
  const completionTokens = Number(usage?.completionTokens ?? 0) || estimateTokens(completionChars);
  const totalTokens = Number(usage?.totalTokens ?? 0) || promptTokens + completionTokens;

  return { promptTokens, completionTokens, totalTokens };
};

/**
 * Validates an API key against the selected provider using a fast minimal request.
 */
export async function validateProviderApiKey(provider, apiKey, model) {
  const trimmedKey = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!trimmedKey) {
    return { valid: false, message: "API key is required." };
  }

  const label = BYOK_PROVIDERS[provider]?.label || provider;

  try {
    if (provider === "groq") {
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        method: "GET",
        headers: { Authorization: `Bearer ${trimmedKey}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        return {
          valid: false,
          message: `Invalid ${label} API key. Please check your key and try again.`,
        };
      }
      return { valid: true };
    }

    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        method: "GET",
        headers: { Authorization: `Bearer ${trimmedKey}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        return {
          valid: false,
          message: `Invalid ${label} API key. Please check your key and try again.`,
        };
      }
      return { valid: true };
    }

    if (provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmedKey)}`,
        {
          method: "GET",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!res.ok) {
        return {
          valid: false,
          message: `Invalid ${label} API key. Please check your key and try again.`,
        };
      }
      return { valid: true };
    }

    if (provider === "claude") {
      const testModel = resolveProviderModel("claude", model);
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": trimmedKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: testModel,
          max_tokens: 1,
          messages: [{ role: "user", content: "ping" }],
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (res.status === 401 || res.status === 403) {
        return {
          valid: false,
          message: `Invalid ${label} API key. Please check your key and try again.`,
        };
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const errMsg = errBody?.error?.message || `HTTP ${res.status}`;
        return {
          valid: false,
          message: `${label} key validation failed: ${errMsg}`,
        };
      }
      return { valid: true };
    }

    return { valid: false, message: `Unsupported provider: ${provider}` };
  } catch (err) {
    return {
      valid: false,
      message: `Unable to validate ${label} API key (${err?.message || "network error"}). Please try again.`,
    };
  }
}

/**
 * Resolves active BYOK credentials for a user from MongoDB (decrypting in memory only).
 */
export async function resolveUserByokCredentials(userId) {
  if (!userId) return null;
  const user = await User.findById(userId)
    .select("+byok.encryptedKey +byok.iv +byok.authTag byok.enabled byok.provider byok.model")
    .lean();

  if (!user?.byok?.enabled || !user?.byok?.provider) {
    return null;
  }

  const apiKey = decryptApiKey({
    encryptedKey: user.byok.encryptedKey,
    iv: user.byok.iv,
    authTag: user.byok.authTag,
  });

  if (!apiKey) {
    return null;
  }

  return {
    provider: user.byok.provider,
    model: resolveProviderModel(user.byok.provider, user.byok.model),
    apiKey,
  };
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function extractRateLimitSnapshot(headers) {
  if (!headers || typeof headers.get !== "function") return null;

  const rawRemaining =
    headers.get("x-ratelimit-remaining-tokens") ??
    headers.get("anthropic-ratelimit-tokens-remaining");
  const rawLimit =
    headers.get("x-ratelimit-limit-tokens") ??
    headers.get("anthropic-ratelimit-tokens-limit");
  const rawReset =
    headers.get("x-ratelimit-reset-tokens") ??
    headers.get("anthropic-ratelimit-tokens-reset");

  const remainingTokens =
    rawRemaining !== null &&
    rawRemaining !== undefined &&
    rawRemaining !== "" &&
    Number.isFinite(Number(rawRemaining))
      ? Number(rawRemaining)
      : null;
  const limitTokens =
    rawLimit !== null &&
    rawLimit !== undefined &&
    rawLimit !== "" &&
    Number.isFinite(Number(rawLimit))
      ? Number(rawLimit)
      : null;
  const resetTokens = rawReset ? String(rawReset) : null;

  if (remainingTokens === null && limitTokens === null && resetTokens === null) {
    return null;
  }

  return {
    remainingTokens,
    limitTokens,
    resetTokens,
    updatedAt: new Date(),
  };
}

/**
 * Increments per-user BYOK telemetry without touching daily platform tokensUsedToday.
 */
export async function recordByokUsage(userId, usage, rateLimit = null) {
  if (!userId) return;
  const promptTokens = Math.max(0, Number(usage?.promptTokens || 0));
  const completionTokens = Math.max(0, Number(usage?.completionTokens || 0));
  const totalTokens = Math.max(0, Number(usage?.totalTokens || promptTokens + completionTokens));
  const resolvedRateLimit = rateLimit || usage?.rateLimit || null;

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - SEVEN_DAYS_MS);

  const setFields = {
    "byok.stats.lastUsedAt": now,
  };
  if (resolvedRateLimit) {
    setFields["byok.rateLimitSnapshot"] = resolvedRateLimit;
  }

  try {
    await User.updateOne(
      { _id: userId },
      {
        $inc: {
          "byok.stats.requests": 1,
          "byok.stats.promptTokens": promptTokens,
          "byok.stats.completionTokens": completionTokens,
          "byok.stats.totalTokens": totalTokens,
        },
        $set: setFields,
        $push: {
          "byok.usageEvents": {
            at: now,
            tokens: totalTokens,
            promptTokens,
            completionTokens,
          },
        },
      },
    );

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      {
        $pull: {
          "byok.usageEvents": { at: { $lt: sevenDaysAgo } },
        },
      },
      { new: true, select: "byok" },
    ).lean();

    return updatedUser?.byok ? computeByokWindowStats(updatedUser.byok) : null;
  } catch (err) {
    console.warn("[BYOK] Failed to record telemetry:", err?.message);
    return null;
  }
}

function splitMessagesForProvider(messages = []) {
  const systemParts = [];
  const chatMessages = [];

  for (const msg of messages) {
    if (!msg || typeof msg.content !== "string") continue;
    if (msg.role === "system") {
      systemParts.push(msg.content);
    } else {
      chatMessages.push({
        role: msg.role === "assistant" ? "assistant" : "user",
        content: msg.content,
      });
    }
  }

  return {
    systemPrompt: systemParts.join("\n\n"),
    chatMessages,
  };
}

/**
 * Executes a non-streaming completion against the user's BYOK provider.
 */
export async function executeByokCompletion({
  provider,
  apiKey,
  model,
  messages,
  temperature = 0.2,
  maxTokens = 1024,
}) {
  const resolvedModel = resolveProviderModel(provider, model);

  if (provider === "groq") {
    const client = new Groq({ apiKey });
    const { data: completion, response } = await client.chat.completions
      .create({
        messages,
        model: resolvedModel,
        temperature,
        max_tokens: maxTokens,
      })
      .withResponse();
    const text = completion?.choices?.[0]?.message?.content || "";
    const usage = normalizeUsage(
      {
        promptTokens: completion?.usage?.prompt_tokens,
        completionTokens: completion?.usage?.completion_tokens,
        totalTokens: completion?.usage?.total_tokens,
      },
      messages,
      text,
    );
    const rateLimit = extractRateLimitSnapshot(response?.headers);
    return { text, usage, rateLimit };
  }

  if (provider === "openai") {
    const client = new OpenAI({ apiKey, timeout: 30000 });
    const isReasoningModel = /^o[134]/i.test(resolvedModel);
    const payload = {
      messages,
      model: resolvedModel,
      ...(isReasoningModel
        ? { max_completion_tokens: maxTokens }
        : { temperature, max_tokens: maxTokens }),
    };
    const { data: completion, response } = await client.chat.completions
      .create(payload)
      .withResponse();
    const text = completion?.choices?.[0]?.message?.content || "";
    const usage = normalizeUsage(
      {
        promptTokens: completion?.usage?.prompt_tokens,
        completionTokens: completion?.usage?.completion_tokens,
        totalTokens: completion?.usage?.total_tokens,
      },
      messages,
      text,
    );
    const rateLimit = extractRateLimitSnapshot(response?.headers);
    return { text, usage, rateLimit };
  }

  if (provider === "gemini") {
    const { systemPrompt, chatMessages } = splitMessagesForProvider(messages);
    const lastUserMsg = chatMessages[chatMessages.length - 1]?.content || "";
    const history = chatMessages.slice(0, -1).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const genAI = new GoogleGenerativeAI(apiKey);
    const geminiModel = genAI.getGenerativeModel({
      model: resolvedModel,
      ...(systemPrompt ? { systemInstruction: systemPrompt } : {}),
    });
    const chat = geminiModel.startChat({ history });
    const result = await chat.sendMessage(lastUserMsg);
    const text = result?.response?.text?.() || "";
    const meta = result?.response?.usageMetadata;
    const usage = normalizeUsage(
      {
        promptTokens: meta?.promptTokenCount,
        completionTokens: meta?.candidatesTokenCount,
        totalTokens: meta?.totalTokenCount,
      },
      messages,
      text,
    );
    return { text, usage };
  }

  if (provider === "claude") {
    const { systemPrompt, chatMessages } = splitMessagesForProvider(messages);
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: resolvedModel,
        max_tokens: maxTokens,
        temperature,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        messages: chatMessages,
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody?.error?.message || `Claude API error (${res.status})`);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const text = Array.isArray(data?.content)
      ? data.content.map((b) => (b.type === "text" ? b.text : "")).join("")
      : "";
    const usage = normalizeUsage(
      {
        promptTokens: data?.usage?.input_tokens,
        completionTokens: data?.usage?.output_tokens,
      },
      messages,
      text,
    );
    const rateLimit = extractRateLimitSnapshot(res.headers);
    return { text, usage, rateLimit };
  }

  throw new Error(`Unsupported BYOK provider: ${provider}`);
}

/**
 * Executes a streaming completion against the user's BYOK provider.
 */
export async function streamByokCompletion({
  provider,
  apiKey,
  model,
  messages,
  temperature = 0.2,
  maxTokens = 3072,
  signal,
  onToken,
}) {
  const resolvedModel = resolveProviderModel(provider, model);
  let fullText = "";
  let rawUsage = {};

  if (provider === "groq") {
    const client = new Groq({ apiKey });
    const { data: stream, response } = await client.chat.completions
      .create({
        messages,
        model: resolvedModel,
        temperature,
        max_tokens: maxTokens,
        stream: true,
      })
      .withResponse();
    const rateLimit = extractRateLimitSnapshot(response?.headers);

    for await (const chunk of stream) {
      if (signal?.aborted) break;
      const token = chunk.choices?.[0]?.delta?.content || "";
      if (token) {
        fullText += token;
        onToken?.(token);
      }
      const chunkUsage = chunk.x_groq?.usage || chunk.usage;
      if (chunkUsage) {
        rawUsage = {
          promptTokens: chunkUsage.prompt_tokens,
          completionTokens: chunkUsage.completion_tokens,
          totalTokens: chunkUsage.total_tokens,
        };
      }
    }

    return { text: fullText, usage: normalizeUsage(rawUsage, messages, fullText), rateLimit };
  }

  if (provider === "openai") {
    const client = new OpenAI({ apiKey, timeout: 30000 });
    const isReasoningModel = /^o[134]/i.test(resolvedModel);
    const payload = {
      messages,
      model: resolvedModel,
      stream: true,
      stream_options: { include_usage: true },
      ...(isReasoningModel
        ? { max_completion_tokens: maxTokens }
        : { temperature, max_tokens: maxTokens }),
    };
    const { data: stream, response } = await client.chat.completions
      .create(payload, { signal })
      .withResponse();
    const rateLimit = extractRateLimitSnapshot(response?.headers);

    for await (const chunk of stream) {
      if (signal?.aborted) break;
      const token = chunk.choices?.[0]?.delta?.content || "";
      if (token) {
        fullText += token;
        onToken?.(token);
      }
      if (chunk.usage) {
        rawUsage = {
          promptTokens: chunk.usage.prompt_tokens,
          completionTokens: chunk.usage.completion_tokens,
          totalTokens: chunk.usage.total_tokens,
        };
      }
    }

    return { text: fullText, usage: normalizeUsage(rawUsage, messages, fullText), rateLimit };
  }

  if (provider === "gemini") {
    const { systemPrompt, chatMessages } = splitMessagesForProvider(messages);
    const lastUserMsg = chatMessages[chatMessages.length - 1]?.content || "";
    const history = chatMessages.slice(0, -1).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const genAI = new GoogleGenerativeAI(apiKey);
    const geminiModel = genAI.getGenerativeModel({
      model: resolvedModel,
      ...(systemPrompt ? { systemInstruction: systemPrompt } : {}),
    });
    const chat = geminiModel.startChat({ history });
    const streamResult = await chat.sendMessageStream(lastUserMsg);

    for await (const chunk of streamResult.stream) {
      if (signal?.aborted) break;
      const token = chunk.text();
      if (token) {
        fullText += token;
        onToken?.(token);
      }
    }

    const finalResp = await streamResult.response.catch(() => null);
    const meta = finalResp?.usageMetadata;
    rawUsage = {
      promptTokens: meta?.promptTokenCount,
      completionTokens: meta?.candidatesTokenCount,
      totalTokens: meta?.totalTokenCount,
    };

    return { text: fullText, usage: normalizeUsage(rawUsage, messages, fullText) };
  }

  if (provider === "claude") {
    const { systemPrompt, chatMessages } = splitMessagesForProvider(messages);
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: resolvedModel,
        max_tokens: maxTokens,
        temperature,
        stream: true,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        messages: chatMessages,
      }),
      signal,
    });

    if (!res.ok || !res.body) {
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody?.error?.message || `Claude API error (${res.status})`);
      err.status = res.status;
      throw err;
    }

    const rateLimit = extractRateLimitSnapshot(res.headers);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      if (signal?.aborted) break;
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;

        try {
          const event = JSON.parse(jsonStr);
          if (event.type === "content_block_delta" && event.delta?.type === "text_delta") {
            const token = event.delta.text || "";
            if (token) {
              fullText += token;
              onToken?.(token);
            }
          } else if (event.type === "message_start" && event.message?.usage) {
            rawUsage.promptTokens = event.message.usage.input_tokens;
          } else if (event.type === "message_delta" && event.usage) {
            rawUsage.completionTokens = event.usage.output_tokens;
          }
        } catch {
          // Ignore malformed partial SSE frames
        }
      }
    }

    return { text: fullText, usage: normalizeUsage(rawUsage, messages, fullText), rateLimit };
  }

  throw new Error(`Unsupported BYOK provider: ${provider}`);
}
