"use client";

import { create } from "zustand";

export const VALID_PAGES = ["overview", "chat", "documents", "profile", "settings"];

const getInitialPage = () => {
  if (typeof window !== "undefined") {
    try {
      const page = new URLSearchParams(window.location.search).get("page");
      if (page && (VALID_PAGES.includes(page) || page === "dashboard")) {
        return page === "dashboard" ? "overview" : page;
      }
    } catch {
      // ignore
    }
  }
  return "chat";
};

const initialPage = getInitialPage();

/**
 * Navigation and UI Store for application-wide UI state
 * Implements 0ms instant client-first URL synchronization
 */
export const useUiStore = create((set, get) => ({
  // Navigation
  activeTab: initialPage,
  activeSection: initialPage,
  sidebarOpen: false,

  // Global Modals State
  modals: {
    pdfViewer: false,
    errorDetails: false,
    confirmAction: false,
  },
  modalData: {},

  // Navigation Actions
  setActiveSection: (section) => get().navigateToPage(section),
  setActiveTab: (tab) => get().navigateToPage(tab),

  navigateToPage: (pageKey) => {
    let target = pageKey === "dashboard" ? "overview" : pageKey;
    if (!VALID_PAGES.includes(target)) {
      target = "chat";
    }

    set({ activeTab: target, activeSection: target });

    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.get("page") !== target) {
          url.searchParams.set("page", target);
          window.history.pushState(null, "", url.pathname + url.search);
        }
      } catch {
        // ignore
      }
    }
  },

  syncFromUrl: () => {
    if (typeof window === "undefined") return;
    try {
      const page = new URLSearchParams(window.location.search).get("page");
      const target =
        page === "dashboard"
          ? "overview"
          : page && VALID_PAGES.includes(page)
          ? page
          : "chat";
      if (get().activeTab !== target) {
        set({ activeTab: target, activeSection: target });
      }
    } catch {
      // ignore
    }
  },

  setSidebarOpen: (sidebarOpen) =>
    set((state) => ({
      sidebarOpen:
        typeof sidebarOpen === "function"
          ? sidebarOpen(state.sidebarOpen)
          : sidebarOpen,
    })),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),

  // Modal Actions
  openModal: (modalName, data = null) =>
    set((state) => ({
      modals: { ...state.modals, [modalName]: true },
      modalData:
        data !== null
          ? { ...state.modalData, [modalName]: data }
          : state.modalData,
    })),

  closeModal: (modalName) =>
    set((state) => ({
      modals: { ...state.modals, [modalName]: false },
      modalData: { ...state.modalData, [modalName]: null },
    })),

  closeAllModals: () =>
    set({
      modals: {
        pdfViewer: false,
        errorDetails: false,
        confirmAction: false,
      },
      modalData: {},
    }),
}));

export default useUiStore;
