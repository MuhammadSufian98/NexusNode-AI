"use client";

import { create } from "zustand";

export const VALID_PAGES = ["overview", "chat", "auditor", "studio", "documents", "profile", "settings"];

// Deterministic initial page for SSR/client hydration parity; syncFromUrl() updates on mount.
const initialPage = "chat";

/**
 * Navigation and UI Store for application-wide UI state
 * Implements 0ms instant client-first URL synchronization
 */
export const useUiStore = create((set, get) => ({
  // Navigation
  activeTab: initialPage,
  activeSection: initialPage,
  sidebarOpen: false,
  settingsTab: "neural",
  focusByok: false,
  setSettingsTab: (settingsTab) => set({ settingsTab }),
  clearFocusByok: () => set({ focusByok: false }),
  openSettingsApiTab: () => {
    set({
      settingsTab: "neural",
      focusByok: true,
      activeTab: "settings",
      activeSection: "settings",
    });
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("page", "settings");
        url.searchParams.set("tab", "api");
        window.history.pushState(null, "", url.pathname + url.search);
      } catch {
        // ignore
      }
    }
  },

  // Global Modals State
  modals: {
    pdfViewer: false,
    errorDetails: false,
    confirmAction: false,
  },
  modalData: {},

  // Global PDF Focus Mode (hides app sidebar & header across Dashboard)
  isPdfFocusMode: false,
  setIsPdfFocusMode: (isPdfFocusMode) => {
    const next = Boolean(isPdfFocusMode);
    if (get().isPdfFocusMode !== next) {
      set({ isPdfFocusMode: next });
    }
  },

  // Guided Onboarding Tutorial Isolation Flag
  isTutorialActive: false,
  setIsTutorialActive: (isTutorialActive) => {
    const next = Boolean(isTutorialActive);
    if (get().isTutorialActive !== next) {
      set({ isTutorialActive: next });
    }
  },

  // Persistent Atomic PDF Citation Preview State
  pdfPreview: {
    isOpen: false,
    documentId: null,
    fileName: null,
    pageNumber: 1,
    snippet: "",
    activeCitation: null,
  },

  openCitationPreview: (citation) =>
    set({
      pdfPreview: {
        isOpen: true,
        documentId: citation?.documentId || null,
        fileName: citation?.documentName || citation?.fileName || "Document.pdf",
        pageNumber: Number(citation?.pageNumber) || 1,
        snippet: citation?.text || citation?.textSnippet || citation?.snippet || "",
        activeCitation: citation || null,
      },
    }),

  closeCitationPreview: () =>
    set((state) => {
      if (!state.isPdfFocusMode && !state.pdfPreview.isOpen) return state;
      return {
        isPdfFocusMode: false,
        pdfPreview: state.pdfPreview.isOpen
          ? { ...state.pdfPreview, isOpen: false }
          : state.pdfPreview,
      };
    }),

  // Live Claim & Citation Auditor Handoff State
  pendingAuditPayload: null,
  setPendingAuditPayload: (payload) => set({ pendingAuditPayload: payload }),
  clearPendingAuditPayload: () => set({ pendingAuditPayload: null }),
  triggerClaimAudit: (payload) => {
    set({ pendingAuditPayload: payload });
    get().navigateToPage("auditor");
  },

  // Navigation Actions
  setActiveSection: (section) => get().navigateToPage(section),
  setActiveTab: (tab) => get().navigateToPage(tab),

  navigateToPage: (pageKey) => {
    let target = pageKey === "dashboard" ? "overview" : pageKey;
    if (!VALID_PAGES.includes(target)) {
      target = "chat";
    }

    if (get().activeTab !== target || get().activeSection !== target) {
      set({ activeTab: target, activeSection: target });
    }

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
      const params = new URLSearchParams(window.location.search);
      const page = params.get("page") || params.get("tab");
      const tab = params.get("tab");
      const target =
        page === "dashboard"
          ? "overview"
          : page && VALID_PAGES.includes(page)
          ? page
          : "chat";
      const updates = {};
      if (get().activeTab !== target || get().activeSection !== target) {
        updates.activeTab = target;
        updates.activeSection = target;
      }
      if (target === "settings" && (tab === "api" || tab === "neural")) {
        updates.settingsTab = "neural";
        updates.focusByok = true;
      }
      if (Object.keys(updates).length > 0) {
        set(updates);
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
      isPdfFocusMode: false,
      modals: {
        pdfViewer: false,
        errorDetails: false,
        confirmAction: false,
      },
      modalData: {},
    }),
}));

export default useUiStore;
