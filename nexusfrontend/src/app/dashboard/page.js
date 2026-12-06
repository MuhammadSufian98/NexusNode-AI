"use client";

import React, { useRef, useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  Menu,
  X,
  ChevronDown,
  Bell,
  User,
  LogOut,
  Loader2,
  CheckCircle2,
  Plus,
  Settings,
  FileText,
  Search,
  MessageSquare,
  Sparkles,
  Command,
  LayoutDashboard,
} from "lucide-react";

import { Toaster } from "react-hot-toast";
import {
  useUiStore,
  useDocumentStore,
  useAuth,
} from "@/store";

import Sidebar from "@/components/dashboard/Sidebar";
import {
  OverviewView,
  DocumentsView,
  ChatView,
  SettingsView,
  ProfileView,
} from "@/components/dashboard";
import ThemeToggle from "@/components/ThemeToggle";
import { ProfileAccountMenu } from "@/components/ui/ProfileAccountMenu";
import { MobileRadialMenu } from "@/components/dashboard/MobileRadialMenu";
import {
  SystemStateScreen,
  WorkspaceErrorBoundary,
} from "@/components/ui/SystemStateScreen";
import ProfilePersonalizationModal from "@/components/dashboard/ProfilePersonalizationModal";
import { CompanionProvider } from "@/components/companion";
import { NEXUS_COMPANION_LINES } from "./nexusCompanionLines";
import dynamic from "next/dynamic";

const StudyExamStudio = dynamic(
  () => import("@/components/studio/StudyExamStudio"),
  { ssr: false }
);

const BlobCompanion = dynamic(
  () => import("@/components/companion").then((m) => m.BlobCompanion),
  { ssr: false }
);

const GuidedTourOverlay = dynamic(
  () => import("@/components/onboarding/GuidedTourOverlay"),
  { ssr: false }
);

export default function Dashboard() {
  const router = useRouter();
  const activeSection = useUiStore((state) => state.activeSection);
  const navigateToPage = useUiStore((state) => state.navigateToPage);
  const syncFromUrl = useUiStore((state) => state.syncFromUrl);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const isPdfFocusMode = useUiStore((state) => state.isPdfFocusMode);

  const isUploading = useDocumentStore((state) => state.isUploading);
  const setIsUploading = useDocumentStore((state) => state.setIsUploading);
  const uploadProgress = useDocumentStore((state) => state.uploadProgress);
  const fetchDocuments = useDocumentStore((state) => state.fetchDocuments);
  const handleFileUpload = useDocumentStore((state) => state.handleFileUpload);
  const documents = useDocumentStore((state) => state.documents) || [];
  const selectDocument = useDocumentStore((state) => state.selectDocument);
  const openCitationPreview = useUiStore((state) => state.openCitationPreview);
  const [isTourOpen, setIsTourOpen] = useState(false);

  const {
    user,
    logout,
    hydrateSession,
    fetchMe,
    isAuthenticated,
    authChecked,
    loading: authLoading,
    serverOffline,
  } = useAuth();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isQuickSwitcherOpen, setIsQuickSwitcherOpen] = useState(false);
  const [isPersonalizationModalOpen, setIsPersonalizationModalOpen] = useState(false);
  const [nudgeDismissedLocally, setNudgeDismissedLocally] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      const dismissedAt = Number(
        localStorage.getItem("nn_profile_nudge_dismissed_at") || 0
      );
      return Boolean(dismissedAt && Date.now() - dismissedAt < 24 * 60 * 60 * 1000);
    } catch {
      return false;
    }
  });

  const showPersonalizationNudge = Boolean(
    user && !user.personalization?.isComplete && !nudgeDismissedLocally && !isUploading
  );

  const handleDismissNudge = () => {
    setNudgeDismissedLocally(true);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("nn_profile_nudge_dismissed_at", String(Date.now()));
      } catch {
        // ignore
      }
    }
  };

  const menuRef = useRef(null);
  const notifRef = useRef(null);
  const globalFileInputRef = useRef(null);
  const hasAutoTriggeredRef = useRef(false);

  // Synchronize URL search params (?page=...) on mount & browser back/forward navigation
  useEffect(() => {
    syncFromUrl();

    const handlePopState = () => {
      syncFromUrl();
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [syncFromUrl]);

  // Keyboard shortcut: Cmd+K / Ctrl+K for quick switcher, Esc to close
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsQuickSwitcherOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setIsQuickSwitcherOpen(false);
        setIsNotificationsOpen(false);
        setIsUserMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsUserMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setIsNotificationsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Hydrate session & fetch initial docs
  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchDocuments();
    }
  }, [isAuthenticated, fetchDocuments]);

  // Auth routing guard (skip redirect when backend is offline so user can retry)
  useEffect(() => {
    if (authChecked && !isAuthenticated && !serverOffline) {
      router.replace("/auth/login");
    }
  }, [authChecked, isAuthenticated, serverOffline, router]);

  // Listen for manual tour replay (Settings / Nexo menu)
  useEffect(() => {
    const handleReplay = () => setIsTourOpen(true);
    window.addEventListener("nexus:start-tour", handleReplay);
    return () => window.removeEventListener("nexus:start-tour", handleReplay);
  }, []);

  // Strict backend showTutorial auto-launch: only once per mount when user.showTutorial === true
  useEffect(() => {
    if (!authChecked || authLoading || !isAuthenticated || !user) return;
    if (user.showTutorial === true && !hasAutoTriggeredRef.current) {
      hasAutoTriggeredRef.current = true;
      const timerId = setTimeout(() => setIsTourOpen(true), 350);
      return () => clearTimeout(timerId);
    }
  }, [authChecked, authLoading, isAuthenticated, user]);

  const sectionMeta = useMemo(() => {
    switch (activeSection) {
      case "overview":
      case "dashboard":
        return {
          title: "Workspace Overview",
          subtitle: "Live intelligence telemetry, documents, and grounding pipeline",
        };
      case "chat":
        return {
          title: "AI Chat",
          subtitle: "Ask questions grounded in your uploaded PDFs",
        };
      case "studio":
        return {
          title: "Study & Exam Studio",
          subtitle: "Author exams, flashcards, quizzes, and cross-paper syntheses",
        };
      case "documents":
        return {
          title: "My Documents",
          subtitle: "Manage and view your indexed PDF library",
        };
      case "profile":
        return {
          title: "Profile & Preferences",
          subtitle: "Manage your identity, profession, and security credentials",
        };
      case "settings":
        return {
          title: "API & Settings",
          subtitle: "Search engine parameters, AI keys, and preferences",
        };
      default:
        return {
          title: "AI Chat",
          subtitle: "Ask questions grounded in your uploaded PDFs",
        };
    }
  }, [activeSection]);

  const handleGlobalUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    await handleFileUpload(file);
    e.target.value = "";
  };

  const handleSignOut = async () => {
    await logout();
    router.push("/auth/login");
  };

  if (!authChecked) {
    return (
      <div className="h-dvh w-screen bg-canvas flex flex-col items-center justify-center font-sans select-none">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-surface border border-border-subtle flex items-center justify-center text-accent">
            <Loader2 size={18} className="animate-spin text-accent" />
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <p className="text-xs font-semibold text-text-primary">
              Verifying Session
            </p>
            <p className="text-[10px] font-mono text-text-muted">
              NexusNode Security
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (serverOffline) {
    return (
      <SystemStateScreen
        variant="offline"
        onRetry={async () => {
          const userObj = await fetchMe();
          if (userObj) {
            fetchDocuments();
          }
        }}
      />
    );
  }

  if (authChecked && !isAuthenticated) {
    return (
      <div className="h-dvh w-screen bg-canvas flex flex-col items-center justify-center font-sans select-none">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-surface border border-border-subtle flex items-center justify-center text-accent">
            <Loader2 size={18} className="animate-spin text-accent" />
          </div>
          <p className="text-xs font-semibold text-text-primary">
            Redirecting to sign in...
          </p>
        </div>
      </div>
    );
  }

  return (
    <CompanionProvider
      defaultName="Nexo"
      dialogueOverrides={NEXUS_COMPANION_LINES}
      onStartTour={() => setIsTourOpen(true)}
    >
      <WorkspaceErrorBoundary>
      <div className="h-dvh w-full max-w-full bg-canvas p-2 sm:p-3 lg:p-4 gap-3 flex font-sans text-text-primary selection:bg-accent-soft overflow-hidden overflow-x-hidden relative">
      <Toaster
        position="top-right"
        toastOptions={{
          className:
            "text-xs font-semibold text-text-primary bg-surface border border-border-subtle shadow-lg rounded-xl",
        }}
      />

      {/* Global Hidden File Input */}
      <input
        ref={globalFileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={handleGlobalUpload}
      />

      {/* DOCKED FLOATING SIDEBAR NAVIGATION (Hidden in PDF Focus Mode) */}
      {!isPdfFocusMode && (
        <Sidebar
          activeSection={activeSection}
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          onNavigate={(key) => {
            if (key === "signout") {
              handleSignOut();
            } else {
              navigateToPage(key);
            }
          }}
          onLogout={handleSignOut}
        />
      )}

      {/* MAIN VIEWPORT CONTAINER */}
      <main className="flex-1 min-w-0 h-full min-h-0 flex flex-col gap-3 z-10 overflow-hidden">
        {/* ========================================================= */}
        {/* FLOATING MINIMALIST TOP HEADER                            */}
        {/* ========================================================= */}
        {!isPdfFocusMode && (
          <header className="h-14 rounded-2xl border border-border-subtle bg-surface/90 backdrop-blur-md shadow-xs px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0 z-30 min-w-0">
            {/* LEFT: Explicit Sidebar Toggle, Section Title & Status Pill */}
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="lg:hidden min-w-[40px] min-h-[40px] -ml-1 rounded-xl flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer shrink-0"
                title="Open navigation menu"
                aria-label="Open navigation menu"
              >
                <Menu size={18} />
              </button>

              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className="text-base font-semibold tracking-tight text-text-primary leading-tight truncate">
                  {sectionMeta.title}
                </h1>

                <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-elevated border border-border-subtle font-mono text-xs text-text-muted">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>512-dim Grounded</span>
                </div>
              </div>
            </div>

          {/* CENTER: Quick Switcher Search Trigger */}
          <div className="hidden md:flex items-center justify-center flex-1 max-w-sm mx-4">
            <button
              type="button"
              onClick={() => setIsQuickSwitcherOpen(true)}
              className="w-full h-8 px-3 rounded-lg bg-surface border border-border-subtle hover:bg-surface-elevated flex items-center justify-between gap-2 text-xs text-text-muted hover:text-text-primary transition-all cursor-pointer"
            >
              <div className="flex items-center gap-2 truncate">
                <Search size={13} className="text-text-muted" />
                <span className="truncate">Jump to section or search...</span>
              </div>
              <kbd className="inline-flex items-center px-1.5 py-0.2 rounded bg-surface-elevated text-[10px] font-mono font-medium text-text-muted border border-border-subtle">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* RIGHT: Actions, Theme Swatch, Notifications, User Avatar */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Primary Action: + Upload PDF */}
            <button
              type="button"
              onClick={() => globalFileInputRef.current?.click()}
              className="h-9 px-3.5 rounded-lg bg-accent text-accent-fg text-xs font-medium flex items-center gap-1.5 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
              aria-label="Upload PDF"
            >
              <Plus size={14} strokeWidth={2.4} />
              <span className="hidden sm:inline">Upload PDF</span>
            </button>

            {/* Theme & Color Preset Switcher */}
            <ThemeToggle compact />

            {/* Notifications Bell Button & Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                className="w-9 h-9 rounded-lg border border-border-subtle bg-surface hover:bg-surface-elevated flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                aria-label="Notifications"
                aria-expanded={isNotificationsOpen}
              >
                <Bell size={15} />
              </button>

              <AnimatePresence>
                {isNotificationsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 mt-2 w-80 rounded-xl bg-surface border border-border-subtle p-4 shadow-xl z-50 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                      <span className="text-xs font-semibold text-text-primary">
                        Notifications
                      </span>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-accent-soft text-accent">
                        All caught up
                      </span>
                    </div>

                    <div className="py-6 flex flex-col items-center justify-center text-center gap-2">
                      <div className="w-10 h-10 rounded-lg bg-surface-elevated border border-border-subtle flex items-center justify-center text-text-muted">
                        <Bell size={18} />
                      </div>
                      <p className="text-xs font-medium text-text-primary mt-1">
                        No new notifications
                      </p>
                      <p className="text-[11px] text-text-muted max-w-[210px] leading-relaxed">
                        Document indexing alerts and system updates will appear here.
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User Profile Pill */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                className="flex items-center gap-2 h-9 px-2 rounded-lg border border-border-subtle bg-surface hover:bg-surface-elevated text-text-primary transition-colors cursor-pointer"
                aria-label="User Profile"
                aria-expanded={isUserMenuOpen}
              >
                <div className="w-6 h-6 rounded-full bg-accent-soft text-accent border border-accent/20 flex items-center justify-center relative overflow-hidden shrink-0">
                  {user?.avatarUrl || user?.avatar ? (
                    <Image
                      src={user.avatarUrl || user.avatar}
                      alt="User avatar"
                      fill
                      sizes="24px"
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <User size={12} />
                  )}
                </div>

                <span className="hidden sm:inline text-xs font-medium max-w-[90px] truncate">
                  {user?.name || user?.email?.split("@")[0] || "Account"}
                </span>

                <ChevronDown
                  size={12}
                  className={`text-text-muted transition-transform duration-150 ${
                    isUserMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <ProfileAccountMenu
                isOpen={isUserMenuOpen}
                onClose={() => setIsUserMenuOpen(false)}
                user={user}
                onNavigate={navigateToPage}
                onLogout={handleSignOut}
                align="top-right"
              />
            </div>
          </div>
        </header>
        )}

        {/* ========================================================= */}
        {/* QUICK SWITCHER MODAL (CMD+K / SEARCH)                     */}
        {/* ========================================================= */}
        <AnimatePresence>
          {isQuickSwitcherOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Quick Switcher"
              className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/40"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.98, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: -6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-lg rounded-xl bg-surface border border-border-subtle p-3 shadow-2xl overflow-hidden flex flex-col gap-2"
              >
                <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
                  <div className="flex items-center gap-2 text-text-muted">
                    <Search size={15} />
                    <span className="text-xs font-medium text-text-secondary">
                      Quick Switcher
                    </span>
                  </div>
                  <kbd className="px-1.5 py-0.2 rounded bg-surface-elevated text-[10px] font-mono text-text-muted border border-border-subtle">
                    ESC
                  </kbd>
                </div>

                <div className="flex flex-col gap-1 py-1">
                  {[
                    { key: "overview", icon: LayoutDashboard, label: "Workspace Overview", desc: "Live intelligence telemetry and workspace activity" },
                    { key: "chat", icon: MessageSquare, label: "AI Chat", desc: "Ask questions grounded in your PDFs" },
                    { key: "documents", icon: FileText, label: "My Documents", desc: "View and manage indexed PDF library" },
                    { key: "profile", icon: User, label: "Profile & Preferences", desc: "Identity, profession, and security credentials" },
                    { key: "settings", icon: Settings, label: "API & Settings", desc: "Search engine models and API keys" },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          navigateToPage(item.key);
                          setIsQuickSwitcherOpen(false);
                        }}
                        className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-surface-elevated text-left transition-colors cursor-pointer group"
                      >
                        <div className="w-8 h-8 rounded-md bg-surface-elevated text-text-secondary group-hover:text-accent border border-border-subtle flex items-center justify-center shrink-0">
                          <Icon size={16} />
                        </div>
                        <div className="flex flex-col flex-1 truncate">
                          <span className="text-xs font-semibold text-text-primary group-hover:text-accent transition-colors">
                            {item.label}
                          </span>
                          <span className="text-[11px] text-text-muted truncate">
                            {item.desc}
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  <div className="h-px bg-border-subtle my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsQuickSwitcherOpen(false);
                      globalFileInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-lg bg-accent-soft hover:bg-accent/15 text-left transition-colors cursor-pointer text-accent font-medium"
                  >
                    <div className="w-8 h-8 rounded-md bg-accent text-accent-fg flex items-center justify-center shrink-0">
                      <Plus size={16} strokeWidth={2.4} />
                    </div>
                    <div className="flex flex-col flex-1">
                      <span className="text-xs font-semibold">
                        Upload New PDF
                      </span>
                      <span className="text-[11px] text-text-muted">
                        Index research papers or textbooks up to 10 MB
                      </span>
                    </div>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ========================================================= */}
        {/* MAIN VIEWPORT STAGE CANVAS                                */}
        {/* ========================================================= */}
        <section className="flex-1 min-h-0 w-full relative flex flex-col overflow-hidden">
          {/* 1. PERSISTENT CHAT VIEW: Kept mounted in background so active SSE stream or PDF preview is preserved */}
          <div
            className={`h-full w-full ${
              activeSection === "chat" ? "flex flex-col flex-1 min-h-0" : "hidden"
            }`}
          >
            <WorkspaceErrorBoundary>
              <ChatView />
            </WorkspaceErrorBoundary>
          </div>

          {/* 2. STUDY & EXAM STUDIO (LOCKED NON-SCROLLING EDITORIAL WORKBENCH) */}
          {activeSection === "studio" && (
            <div className="flex flex-col flex-1 min-h-0 h-full w-full overflow-hidden">
              <WorkspaceErrorBoundary>
                <StudyExamStudio
                  readyDocuments={documents.filter(
                    (d) => d.status === "ready" || d.status === "completed" || !d.status
                  )}
                  user={user}
                  onJumpToPage={(pageNumber, docId) => {
                    const ready = documents.filter(
                      (d) => d.status === "ready" || d.status === "completed" || !d.status
                    );
                    const targetDoc =
                      ready.find((d) => String(d.id || d._id) === String(docId)) ||
                      ready[0];
                    if (targetDoc) {
                      selectDocument(targetDoc);
                    }
                    openCitationPreview({
                      documentId: docId || targetDoc?.id || targetDoc?._id,
                      fileName: targetDoc?.name,
                      pageNumber: pageNumber || 1,
                      pageCount: targetDoc?.pages || targetDoc?.totalPageCount,
                    });
                    navigateToPage("chat");
                  }}
                />
              </WorkspaceErrorBoundary>
            </div>
          )}

          {/* 3. DOCKED VIEWS CONTAINER (DOCUMENTS, PROFILE, SETTINGS, OVERVIEW) */}
          {activeSection !== "chat" && activeSection !== "studio" && (
            <div
              className="flex-1 min-h-0 w-full relative overflow-y-auto overscroll-contain custom-scrollbar rounded-2xl border border-border-subtle bg-surface shadow-xs"
              style={{ willChange: "scroll-position" }}
              data-lenis-prevent
            >
              <AnimatePresence mode="wait">
                {activeSection === "documents" && (
                  <DocumentsView
                    key="documents"
                    isUploading={isUploading}
                    uploadProgress={uploadProgress}
                  />
                )}
                {activeSection === "profile" && <ProfileView key="profile" />}
                {activeSection === "settings" && <SettingsView key="settings" />}
                {(activeSection === "dashboard" ||
                  activeSection === "overview") && (
                  <OverviewView key="overview" />
                )}
              </AnimatePresence>
            </div>
          )}
        </section>
      </main>

      {/* ========================================================= */}
      {/* CORNER UPLOADING STATUS CARD                              */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isUploading && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="fixed bottom-6 right-6 z-50 bg-surface border border-border-subtle rounded-xl p-4 w-80 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3 mb-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-accent-soft border border-accent/20 flex items-center justify-center text-accent">
                  {uploadProgress === 100 ? (
                    <CheckCircle2 size={16} className="text-emerald-500" />
                  ) : (
                    <Loader2 size={16} className="animate-spin text-accent" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold text-text-primary leading-tight">
                    {uploadProgress === 100
                      ? "Document Ready"
                      : "Processing Document"}
                  </p>
                  <p className="text-[10px] text-text-muted mt-0.5">
                    {uploadProgress < 100
                      ? `Uploading and indexing (${uploadProgress}%)`
                      : "Complete and ready for chat"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsUploading(false)}
                className="text-text-muted hover:text-text-primary p-1 rounded-md hover:bg-surface-elevated transition-colors"
                title="Dismiss"
              >
                <X size={13} />
              </button>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-1.5 bg-surface-elevated rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-accent rounded-full"
                animate={{ width: `${uploadProgress}%` }}
                transition={{ ease: "easeOut", duration: 0.2 }}
              />
            </div>

            <div className="flex items-center justify-between mt-2 pt-1 font-mono text-[9px] text-text-muted">
              <span>PDF Ingestion</span>
              <span>{uploadProgress}%</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom-Left Radial Arc Navigation Fan Menu */}
      <MobileRadialMenu
        activeSection={activeSection}
        onNavigate={navigateToPage}
      />

      {/* Non-Intrusive Bottom-Right Profile Completion Nudge */}
      <AnimatePresence>
        {showPersonalizationNudge && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed bottom-5 right-5 z-40 max-w-xs rounded-2xl border border-border-subtle bg-surface/95 backdrop-blur-md p-4 shadow-lg space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h3 className="text-xs font-bold text-text-primary">
                  Personalize your AI answers
                </h3>
                <p className="text-[11px] text-text-secondary leading-relaxed">
                  Tell NexusNode your role and qualification so explanations match your level.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismissNudge}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer shrink-0"
                title="Later"
                aria-label="Dismiss profile nudge"
              >
                <X size={14} />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPersonalizationModalOpen(true)}
                className="flex-1 py-1.5 px-3 rounded-xl bg-accent text-accent-fg text-xs font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
              >
                Complete Profile
              </button>
              <button
                type="button"
                onClick={handleDismissNudge}
                className="py-1.5 px-2.5 rounded-xl text-xs font-semibold text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer"
              >
                Later
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProfilePersonalizationModal
        isOpen={isPersonalizationModalOpen}
        onClose={() => setIsPersonalizationModalOpen(false)}
      />
      <BlobCompanion />
      <GuidedTourOverlay
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
      />
      </div>
    </WorkspaceErrorBoundary>
    </CompanionProvider>
  );
}
