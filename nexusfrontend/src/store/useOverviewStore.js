"use client";

import { create } from "zustand";
import { createInitialOverview } from "@/types/schemas";
import { overviewApi } from "@/services/overviewApi";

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

  fetchOverviewData: async () => {
    set({ isLoading: true });
    try {
      const payload = await overviewApi.getOverviewStats();
      const stats = payload?.data || payload || {};
      const nextOverview = createInitialOverview(stats);
      set({ overviewData: nextOverview, isLoading: false });
      return nextOverview;
    } catch {
      set({ isLoading: false });
      return get().overviewData;
    }
  },
}));

export default useOverviewStore;
