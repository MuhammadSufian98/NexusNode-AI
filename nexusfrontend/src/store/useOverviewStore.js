"use client";

import { create } from "zustand";
import { createInitialOverview } from "@/types/schemas";

/**
 * Domain store for Overview Analytics and Dashboard Metrics
 * Client-side overview metrics are derived dynamically from useDocumentStore and useChatStore.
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
    // Client metrics are computed dynamically in OverviewView without hitting the missing backend endpoint.
    return get().overviewData;
  },
}));

export default useOverviewStore;
