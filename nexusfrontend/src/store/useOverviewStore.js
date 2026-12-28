"use client";

import { create } from "zustand";
import { createInitialOverview } from "@/types/schemas";
import { overviewApi } from "@/services/overviewApi";
import { useAuth } from "./authStore";
import { useSettingsStore } from "./useSettingsStore";

/**
 * Domain store for Overview Analytics and Dashboard Metrics
 */
export const useOverviewStore = create((set, get) => ({
  overviewData: createInitialOverview(),
  isLoading: false,

  setOverviewData: (updater) =>
    set((state) => ({
      overviewData:
        typeof updater === "function" ? updater(state.overviewData) : updater,
    })),

  updateOverviewByok: (byok) => {
    if (!byok || typeof byok !== "object") return;
    set((state) => ({
      overviewData: {
        ...state.overviewData,
        byok: {
          ...(state.overviewData?.byok || {}),
          ...byok,
        },
      },
    }));
  },

  fetchOverviewData: async () => {
    if (useAuth.getState().authStatus !== "authenticated") {
      set({ isLoading: false });
      return get().overviewData;
    }
    set({ isLoading: true });
    try {
      const payload = await overviewApi.getOverviewStats({
        headers: { "Cache-Control": "no-store, no-cache" },
        params: { _t: Date.now() },
      });
      const stats = payload?.data || payload || {};
      const nextOverview = createInitialOverview(stats);
      set({ overviewData: nextOverview, isLoading: false });

      if (stats?.byok && typeof stats.byok === "object") {
        useAuth.getState().updateByok?.(stats.byok);
        useSettingsStore.setState((s) => ({
          byokStats: {
            ...s.byokStats,
            requestsCount: Number(stats.byok.totalRequests ?? stats.byok.requestsCount ?? s.byokStats?.requestsCount ?? 0),
            tokensUsed: Number(stats.byok.totalTokens ?? stats.byok.tokensUsed ?? s.byokStats?.tokensUsed ?? 0),
            usage5h: Number(stats.byok.tokens5h ?? stats.byok.usage5h ?? s.byokStats?.usage5h ?? 0),
            usage24h: Number(stats.byok.tokens24h ?? stats.byok.usage24h ?? s.byokStats?.usage24h ?? 0),
            usage7d: Number(stats.byok.tokens7d ?? stats.byok.usage7d ?? s.byokStats?.usage7d ?? 0),
            rateLimit: stats.byok.rateLimit !== undefined ? stats.byok.rateLimit : s.byokStats?.rateLimit ?? null,
          },
        }));
      }

      return nextOverview;
    } catch {
      set({ isLoading: false });
      return get().overviewData;
    }
  },
}));

export default useOverviewStore;
