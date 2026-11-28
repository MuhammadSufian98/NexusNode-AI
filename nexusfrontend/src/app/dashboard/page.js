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

import Sidebar, { smoothLayoutTransition } from "@/components/dashboard/Sidebar";
import {
  OverviewView,
  DocumentsView,
  ChatView,
  SettingsView,
  ProfileView,
} from "@/components/dashboard";
import ThemeToggle from "@/components/ThemeToggle";

export default function Dashboard() {
  const router = useRouter();
  const activeSection = useUiStore((state) => state.activeSection);
  const activeTab = useUiStore((state) => state.activeTab);
  const navigateToPage = useUiStore((state) => state.navigateToPage);
  const syncFromUrl = useUiStore((state) => state.syncFromUrl);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);

  const isUploading = useDocumentStore((state) => state.isUploading);
  const setIsUploading = useDocumentStore((state) => state.setIsUploading);
  const uploadProgress = useDocumentStore((state) => state.uploadProgress);
  const fetchDocuments = useDocumentStore((state) => state.fetchDocuments);
  const handleFileUpload = useDocumentStore((state) => state.handleFileUpload);

  const { user, logout, hydrateSession, isAuthenticated, authChecked } =
    useAuth();
  const [isDesktop, setIsDesktop] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isQuickSwitcherOpen, setIsQuickSwitcherOpen] = useState(false);

  const menuRef = useRef(null);
  const notifRef = useRef(null);
  const globalFileInputRef = useRef(null);

  // Synchronize URL search params (?page=...) on mount & browser back/forward navigation
  useEffect(() => {
    syncFromUrl();

    const handlePopState = () => {
      syncFromUrl();
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [syncFromUrl]);

  // Sync viewport for layout padding coordination
  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const syncViewport = () => setIsDesktop(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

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

  // Auth routing guard
  useEffect(() => {
    if (authChecked && !isAuthenticated) {
      router.replace("/auth/login");
    }
  }, [authChecked, isAuthenticated, router]);

  // Self-explanatory, typo-free human-friendly titles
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
      case "dashboard":
      case "overview":
        return {
          title: "Workspace Overview",
          subtitle: "Quick summary of your documents, chats, and usage",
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

  // Loading skeleton while verifying session - prevents unauthenticated layout flash
  if (!authChecked) {
    return (
      <div className="h-dvh w-screen bg-canvas flex flex-col items-center justify-center font-sans select-none">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-accent-soft border border-accent/20 flex items-center justify-center text-accent animate-pulse">
            <Loader2 size={20} className="animate-spin text-accent" />
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <p className="text-xs font-bold text-text-primary tracking-tight">
              Verifying Session
            </p>
            <p className="text-[10px] font-mono text-text-muted">
              NexusNode Security • Authenticating tokens
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (authChecked && !isAuthenticated) {
    return null;
  }

  return (
    <div className="h-dvh w-screen bg-canvas flex font-sans text-text-primary selection:bg-accent-soft overflow-hidden relative">
      {/* ========================================================= */}
      {/* AMBIENT SPATIAL BACKDROP MESH (GPU-FREE RADIAL GRADIENTS) */}
      {/* ========================================================= */}
      <div
        className="fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none"
        style={{
          background: `
            radial-gradient(circle at 15% 15%, color-mix(in srgb, var(--color-accent) 18%, transparent) 0%, transparent 48%),
            radial-gradient(circle at 85% 80%, color-mix(in srgb, var(--color-accent-secondary) 15%, transparent) 0%, transparent 50%),
            var(--color-canvas)
          `,
          transform: "translateZ(0)",
        }}
        aria-hidden="true"
      >
        {/* Subtle Hairline Dot Grid Matrix */}
        <div
          className="absolute inset-0 opacity-[0.04] pointer-events-none"
          style={{
            backgroundImage: "radial-gradient(currentColor 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
      </div>

      <Toaster
        position="top-right"
        toastOptions={{
          className:
            "text-xs font-semibold text-text-primary liquid-glass-card shadow-lg rounded-xl",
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

      {/* SIDEBAR NAVIGATION */}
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
        onUploadClick={() => globalFileInputRef.current?.click()}
      />

      {/* MAIN VIEWPORT CONTAINER */}
      <motion.main
        initial={false}
        animate={{
          paddingLeft: isDesktop ? (sidebarOpen ? 276 : 88) : 0,
        }}
        transition={smoothLayoutTransition}
        style={{ willChange: "padding-left" }}
        className="flex-1 h-dvh min-h-0 flex flex-col w-full z-10 p-2.5 pb-20 lg:pb-2.5 gap-2.5"
      >
        {/* ========================================================= */}
        {/* FLOATING PILL TOP BAR (LIQUID GLASS, 3 BALANCED ZONES)     */}
        {/* ========================================================= */}
        <header className="h-14 liquid-glass-pill rounded-full flex items-center justify-between px-3 sm:px-4 shrink-0 shadow-lg relative z-30">
          {/* ZONE 1 (LEFT): Mobile Menu & Section Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden p-2 rounded-full liquid-glass-button text-text-secondary hover:text-text-primary transition-colors cursor-pointer active:scale-95 shrink-0"
              title="Open Navigation"
              aria-label="Open Navigation"
            >
              <Menu size={16} />
            </button>

            <div className="flex flex-col justify-center min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-text-primary leading-tight truncate">
                {sectionMeta.title}
              </h1>
              <p className="text-[11px] font-normal text-text-muted hidden md:block truncate">
                {sectionMeta.subtitle}
              </p>
            </div>
          </div>

          {/* ZONE 2 (CENTER DESKTOP): Interactive Quick-Jump Pill Button */}
          <div className="hidden lg:flex items-center justify-center flex-1 max-w-md mx-4">
            <button
              type="button"
              onClick={() => setIsQuickSwitcherOpen(true)}
              className="w-full h-9 px-3.5 rounded-full liquid-glass-card hover:border-accent/40 flex items-center justify-between gap-2.5 text-xs text-text-muted hover:text-text-primary transition-all cursor-pointer shadow-xs group active:scale-[0.99]"
            >
              <div className="flex items-center gap-2 truncate">
                <span className="w-2 h-2 rounded-full bg-accent animate-pulse shrink-0" />
                <span className="truncate">Jump to section or upload a PDF...</span>
              </div>
              <kbd className="hidden xl:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-surface text-[10px] font-mono font-bold text-text-muted border border-border-subtle shadow-2xs">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* ZONE 3 (RIGHT): Upload PDF, Theme Toggle, Notifications, Profile Pill */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Primary Action: + Upload PDF */}
            <button
              type="button"
              onClick={() => globalFileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-accent text-accent-fg text-xs font-bold shadow-md hover:opacity-95 active:scale-[0.97] transition-all cursor-pointer"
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
                className="w-10 h-10 rounded-full liquid-glass-button flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer active:scale-95 relative"
                aria-label="Notifications"
                aria-expanded={isNotificationsOpen}
              >
                <Bell size={16} strokeWidth={2} />
              </button>

              <AnimatePresence>
                {isNotificationsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 mt-2 w-80 rounded-2xl liquid-glass-card p-4 shadow-2xl z-50 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-text-primary">
                          Notifications
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-accent-soft text-accent">
                        All caught up
                      </span>
                    </div>

                    <div className="py-6 flex flex-col items-center justify-center text-center gap-2">
                      <div className="w-11 h-11 rounded-2xl bg-surface-elevated border border-border-subtle flex items-center justify-center text-text-muted">
                        <Bell size={20} strokeWidth={1.8} />
                      </div>
                      <p className="text-xs font-bold text-text-primary mt-1">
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
                className="flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-full liquid-glass-button text-text-primary transition-all cursor-pointer active:scale-95"
                aria-label="User Profile"
                aria-expanded={isUserMenuOpen}
              >
                <div className="w-8 h-8 rounded-full bg-accent text-accent-fg flex items-center justify-center relative overflow-hidden shrink-0 shadow-xs">
                  {user?.avatarUrl || user?.avatar ? (
                    <Image
                      src={user.avatarUrl || user.avatar}
                      alt="User avatar"
                      fill
                      sizes="32px"
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <User size={15} />
                  )}
                  <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 border border-surface" />
                </div>

                <span className="hidden sm:inline text-xs font-bold max-w-[100px] truncate">
                  {user?.name || user?.email?.split("@")[0] || "Account"}
                </span>

                <ChevronDown
                  size={12}
                  className={`text-text-muted transition-transform duration-200 ${
                    isUserMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {/* Profile Dropdown Panel */}
              <AnimatePresence>
                {isUserMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 mt-2 w-60 rounded-2xl liquid-glass-card p-2 z-50 shadow-2xl flex flex-col gap-1"
                  >
                    <div className="px-3 py-2 rounded-xl bg-surface-elevated/70 border border-border-subtle mb-1">
                      <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider">
                        Signed In As
                      </p>
                      <p className="text-xs font-bold text-text-primary truncate mt-0.5">
                        {user?.email || "user@nexusnode.ai"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        navigateToPage("profile");
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-surface-elevated text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer text-left active:scale-[0.98]"
                    >
                      <User size={14} className="text-text-muted" />
                      <span>Profile & Preferences</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        navigateToPage("settings");
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-surface-elevated text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer text-left active:scale-[0.98]"
                    >
                      <Settings size={14} className="text-text-muted" />
                      <span>API & Settings</span>
                    </button>

                    <div className="h-px bg-border-subtle my-1" />

                    <button
                      type="button"
                      onClick={async () => {
                        setIsUserMenuOpen(false);
                        await handleSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-500/10 text-xs font-semibold text-rose-500 transition-colors cursor-pointer text-left active:scale-[0.98]"
                    >
                      <LogOut size={14} />
                      <span>Log Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* ========================================================= */}
        {/* QUICK SWITCHER MODAL (CMD+K / SEARCH)                     */}
        {/* ========================================================= */}
        <AnimatePresence>
          {isQuickSwitcherOpen && (
            <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/40 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: -10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -10 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-lg rounded-3xl liquid-glass-stage p-3 shadow-2xl overflow-hidden flex flex-col gap-2"
              >
                <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
                  <div className="flex items-center gap-2 text-text-muted">
                    <Search size={16} />
                    <span className="text-xs font-medium text-text-secondary">
                      Quick Switcher
                    </span>
                  </div>
                  <kbd className="px-2 py-0.5 rounded-md bg-surface text-[10px] font-mono text-text-muted border border-border-subtle">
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
                        className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-surface-elevated text-left transition-colors cursor-pointer active:scale-[0.99] group"
                      >
                        <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                          <Icon size={18} />
                        </div>
                        <div className="flex flex-col flex-1 truncate">
                          <span className="text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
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
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-accent-soft hover:bg-accent/15 text-left transition-colors cursor-pointer active:scale-[0.99] text-accent font-semibold"
                  >
                    <div className="w-9 h-9 rounded-xl bg-accent text-accent-fg flex items-center justify-center shrink-0">
                      <Plus size={18} strokeWidth={2.4} />
                    </div>
                    <div className="flex flex-col flex-1">
                      <span className="text-xs font-bold">
                        Upload New PDF
                      </span>
                      <span className="text-[11px] text-text-muted">
                        Index research papers or textbooks up to 50 MB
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
        <section
          className={`flex-1 min-h-0 w-full relative flex flex-col ${
            activeSection === "chat"
              ? "bg-transparent border-0 rounded-none shadow-none overflow-hidden"
              : "rounded-[26px] liquid-glass-stage overflow-hidden shadow-xl"
          }`}
        >
          {/* 1. PERSISTENT CHAT VIEW: Kept mounted in background so active SSE stream or PDF preview is preserved */}
          <div
            className={`h-full w-full ${
              activeSection === "chat" ? "flex flex-col flex-1 min-h-0" : "hidden"
            }`}
          >
            <ChatView />
          </div>

          {/* 2. DOCKED VIEWS CONTAINER (DOCUMENTS, PROFILE, SETTINGS) */}
          {activeSection !== "chat" && (
            <div
              className="flex-1 min-h-0 w-full relative overflow-y-auto overscroll-contain custom-scrollbar"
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
      </motion.main>

      {/* ========================================================= */}
      {/* CORNER UPLOADING STATUS CARD                              */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isUploading && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed bottom-6 right-6 z-50 liquid-glass-card rounded-2xl p-4 w-80 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 mb-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-accent-soft border border-accent/30 flex items-center justify-center text-accent">
                  {uploadProgress === 100 ? (
                    <CheckCircle2 size={16} className="text-emerald-500" />
                  ) : (
                    <Loader2 size={16} className="animate-spin text-accent" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-text-primary leading-tight">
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
                className="text-text-muted hover:text-text-primary p-1 rounded-lg hover:bg-surface-elevated transition-colors"
                title="Dismiss"
              >
                <X size={13} />
              </button>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-1.5 bg-surface-elevated rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] rounded-full"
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
    </div>
  );
}
