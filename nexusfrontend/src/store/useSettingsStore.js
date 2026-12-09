"use client";

import { create } from "zustand";
import { toast } from "react-hot-toast";
import { settingsApi } from "@/services/settingsApi";
import { createInitialSettings, formatSettingsConfig } from "@/types/schemas";
import { getDefaultModelForProvider } from "@/lib/byokProviders";
import { useAuth } from "./authStore";

const syncAuthByok = ({
  enabled,
  hasKey,
  provider,
  model,
  maskedKey,
  requestsCount,
  tokensUsed,
  usage5h,
  usage24h,
  usage7d,
  rateLimit,
}) => {
  useAuth.setState((state) => {
    if (!state.user) return state;
    const prevByok = state.user.byok || {};
    return {
      user: {
        ...state.user,
        customLlmConfig: {
          ...(state.user.customLlmConfig || {}),
          preferredProvider: provider ?? state.user.customLlmConfig?.preferredProvider ?? "groq",
          useCustomKeys: Boolean(enabled),
          model: model ?? state.user.customLlmConfig?.model,
        },
        byok: {
          ...prevByok,
          enabled: Boolean(enabled),
          hasKey: hasKey !== undefined ? Boolean(hasKey) : prevByok.hasKey,
          provider: provider ?? prevByok.provider ?? "groq",
          model: model ?? prevByok.model ?? getDefaultModelForProvider(provider || "groq"),
          maskedKey: maskedKey !== undefined ? maskedKey : prevByok.maskedKey || "",
          requestsCount: requestsCount ?? prevByok.requestsCount ?? 0,
          tokensUsed: tokensUsed ?? prevByok.tokensUsed ?? 0,
          usage5h: usage5h ?? prevByok.usage5h ?? 0,
          usage24h: usage24h ?? prevByok.usage24h ?? 0,
          usage7d: usage7d ?? prevByok.usage7d ?? 0,
          rateLimit: rateLimit !== undefined ? rateLimit : prevByok.rateLimit ?? null,
        },
      },
    };
  });
};

/**
 * Domain store for User Settings, Neural Engine BYOK Configuration, and Vault Security Actions
 */
export const useSettingsStore = create((set, get) => ({
  config: createInitialSettings(),
  selectedProvider: "groq",
  selectedModel: "openai/gpt-oss-20b",
  useCustomKeys: false,
  apiKey: "",
  theme: "light",
  language: "en",
  savedConfig: {
    groq: { configured: false, maskedKey: "", model: "openai/gpt-oss-20b" },
    openai: { configured: false, maskedKey: "", model: "gpt-4o-mini" },
    gemini: { configured: false, maskedKey: "", model: "gemini-2.5-flash" },
    claude: { configured: false, maskedKey: "", model: "claude-3-5-haiku-latest" },
  },
  byokStats: {
    requestsCount: 0,
    tokensUsed: 0,
    usage5h: 0,
    usage24h: 0,
    usage7d: 0,
    rateLimit: null,
  },

  // Action status indicators
  loadingConfig: true,
  savingKey: false,
  togglingKey: false,
  removingKey: false,
  wiping: false,
  resetting: false,
  indexing: false,

  // Setters
  setSelectedProvider: (selectedProvider) =>
    set((state) => {
      const savedModel = state.savedConfig?.[selectedProvider]?.model;
      return {
        selectedProvider,
        selectedModel: savedModel || getDefaultModelForProvider(selectedProvider),
      };
    }),
  setSelectedModel: (selectedModel) => set({ selectedModel }),
  setUseCustomKeys: (useCustomKeys) => set({ useCustomKeys }),
  setApiKey: (apiKey) => set({ apiKey }),
  setTheme: (theme) => set({ theme }),
  setLanguage: (language) => set({ language }),

  // 1. Fetch & Load Settings
  loadSettings: async () => {
    try {
      set({ loadingConfig: true });
      const res = await settingsApi.getSettingsConfig();
      const payload = res?.data || res;

      if (payload) {
        const formatted = formatSettingsConfig(payload);
        const provider = formatted.provider || "groq";
        const model =
          formatted.model ||
          formatted[provider]?.model ||
          formatted.byok?.model ||
          getDefaultModelForProvider(provider);
        const enabled = Boolean(formatted.useCustomKeys ?? formatted.byok?.enabled);
        const requestsCount = Number(formatted.byok?.requestsCount || 0);
        const tokensUsed = Number(formatted.byok?.tokensUsed || 0);
        const usage5h = Number(
          formatted.byok?.usage5h ?? formatted.byok?.tokens5h ?? tokensUsed ?? 0
        );
        const usage24h = Number(
          formatted.byok?.usage24h ?? formatted.byok?.tokens24h ?? tokensUsed ?? 0
        );
        const usage7d = Number(
          formatted.byok?.usage7d ?? formatted.byok?.tokens7d ?? tokensUsed ?? 0
        );
        const rateLimit = formatted.byok?.rateLimit || null;
        const activeMaskedKey =
          formatted.byok?.maskedKey || formatted[provider]?.maskedKey || "";
        const hasKey = Boolean(
          formatted.byok?.hasKey ||
            formatted.groq?.configured ||
            formatted.openai?.configured ||
            formatted.gemini?.configured ||
            formatted.claude?.configured
        );

        set({
          config: formatted,
          selectedProvider: provider,
          selectedModel: model,
          useCustomKeys: enabled,
          savedConfig: {
            groq: formatted.groq || { configured: false, maskedKey: "", model: "openai/gpt-oss-20b" },
            openai: formatted.openai || { configured: false, maskedKey: "", model: "gpt-4o-mini" },
            gemini: formatted.gemini || { configured: false, maskedKey: "", model: "gemini-2.5-flash" },
            claude: formatted.claude || { configured: false, maskedKey: "", model: "claude-3-5-haiku-latest" },
          },
          byokStats: { requestsCount, tokensUsed, usage5h, usage24h, usage7d, rateLimit },
          theme: formatted.general?.theme || "light",
          language: formatted.general?.language || "en",
          loadingConfig: false,
        });

        syncAuthByok({
          enabled,
          hasKey,
          provider,
          model,
          maskedKey: activeMaskedKey,
          requestsCount,
          tokensUsed,
          usage5h,
          usage24h,
          usage7d,
          rateLimit,
        });
        return formatted;
      }
      set({ loadingConfig: false });
      return null;
    } catch {
      set({ loadingConfig: false });
      return null;
    }
  },

  fetchSettings: async () => get().loadSettings(),

  // 2. Save & Verify Neural Engine Key
  saveNeuralKey: async ({ provider, apiKey, model, useCustomKeys = true }) => {
    const targetProvider = provider || get().selectedProvider;
    const targetModel =
      model || get().selectedModel || getDefaultModelForProvider(targetProvider);
    const targetKey = apiKey || get().apiKey;

    if (!targetKey || !targetKey.trim()) {
      toast.error("Please enter a valid API key string.");
      return { ok: false, message: "Please enter a valid API key string." };
    }

    try {
      set({ savingKey: true });
      const res = await settingsApi.saveNeuralKey({
        provider: targetProvider,
        apiKey: targetKey.trim(),
        model: targetModel,
        useCustomKeys,
      });

      if (res?.success || res?.status === "success") {
        const msg = "Personal API key verified and saved!";
        toast.success(msg);
        const maskedKey = res.maskedKey || `${targetKey.trim().slice(0, 4)}...${targetKey.trim().slice(-4)}`;
        set((state) => ({
          savedConfig: {
            ...state.savedConfig,
            [targetProvider]: {
              configured: true,
              maskedKey,
              model: targetModel,
            },
          },
          selectedProvider: targetProvider,
          selectedModel: targetModel,
          apiKey: "",
          useCustomKeys: Boolean(useCustomKeys),
          savingKey: false,
        }));
        syncAuthByok({
          enabled: Boolean(useCustomKeys),
          hasKey: true,
          provider: targetProvider,
          model: targetModel,
          maskedKey,
        });
        return { ok: true, message: msg };
      }
      set({ savingKey: false });
      return { ok: false, message: res?.message || "Failed to save key." };
    } catch (err) {
      set({ savingKey: false });
      const msg = err?.userFriendlyMessage || err?.message || "Failed to encrypt and store key.";
      toast.error(msg);
      return { ok: false, message: msg };
    }
  },

  // 2b. Toggle Enable / Pause Custom Key
  toggleCustomKeys: async (nextEnabled) => {
    const provider = get().selectedProvider;
    const model = get().selectedModel || getDefaultModelForProvider(provider);
    const enabled = Boolean(nextEnabled);

    set({ togglingKey: true, useCustomKeys: enabled });
    syncAuthByok({ enabled, provider, model });

    try {
      await settingsApi.saveNeuralKey({
        provider,
        model,
        useCustomKeys: enabled,
      });
      toast.success(
        enabled
          ? `Custom ${provider.toUpperCase()} key enabled.`
          : "Custom key paused. Using platform quota."
      );
      set({ togglingKey: false });
      return true;
    } catch (err) {
      set({ togglingKey: false, useCustomKeys: !enabled });
      syncAuthByok({ enabled: !enabled, provider, model });
      toast.error(err?.userFriendlyMessage || err?.message || "Failed to update custom key status.");
      return false;
    }
  },

  // 2c. Remove Saved Key
  removeNeuralKey: async (providerOverride) => {
    const provider = providerOverride || get().selectedProvider;
    set({ removingKey: true });
    try {
      try {
        await settingsApi.deleteNeuralKey(provider);
      } catch (delErr) {
        // Fallback if backend only exposes PUT /api/settings/neural-keys
        if (delErr?.response?.status === 404 || delErr?.response?.status === 405) {
          await settingsApi.saveNeuralKey({
            provider,
            apiKey: "",
            removeKey: true,
            useCustomKeys: false,
          });
        } else {
          throw delErr;
        }
      }

      set((state) => ({
        savedConfig: {
          ...state.savedConfig,
          [provider]: {
            configured: false,
            maskedKey: "",
            model: getDefaultModelForProvider(provider),
          },
        },
        useCustomKeys: state.selectedProvider === provider ? false : state.useCustomKeys,
        removingKey: false,
      }));
      if (get().selectedProvider === provider) {
        syncAuthByok({
          enabled: false,
          hasKey: false,
          provider,
          model: get().selectedModel,
          maskedKey: "",
        });
      }
      toast.success("API key removed.");
      return true;
    } catch (err) {
      set({ removingKey: false });
      toast.error(err?.userFriendlyMessage || err?.message || "Failed to remove API key.");
      return false;
    }
  },

  // 3. Vault Purge / Wipe
  purgeVault: async () => {
    try {
      set({ wiping: true });
      const res = await settingsApi.purgeVault();
      toast.success(res.message || "Vault purged successfully.");
      set({ wiping: false });
      return true;
    } catch (err) {
      set({ wiping: false });
      toast.error(err.message || "Wipe failed.");
      return false;
    }
  },

  // 4. Clear Chat Logs
  clearChatLogs: async () => {
    try {
      set({ resetting: true });
      const res = await settingsApi.clearChatLogs();
      toast.success(res.message || "Chat logs cleared successfully.");
      set({ resetting: false });
      return true;
    } catch (err) {
      set({ resetting: false });
      toast.error(err.message || "Failed to clear logs.");
      return false;
    }
  },

  // 5. Reindex Assets
  reindexAssets: async () => {
    try {
      set({ indexing: true });
      const res = await settingsApi.reindexAssets();
      toast.success(res.message || "Vault assets reindexed.");
      set({ indexing: false });
      return true;
    } catch (err) {
      set({ indexing: false });
      toast.error(err.message || "Reindexing failed.");
      return false;
    }
  },
}));

export default useSettingsStore;
