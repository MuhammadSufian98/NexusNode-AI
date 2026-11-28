"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import {
  LayoutDashboard,
  MessageSquare,
  FileText,
  User,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronUp,
  Plus,
} from "lucide-react";
import { useDocumentStore } from "@/store";

const sidebarItems = [
  { key: "overview", icon: LayoutDashboard, label: "Overview" },
  { key: "chat", icon: MessageSquare, label: "AI Chat" },
  { key: "documents", icon: FileText, label: "My Documents" },
  { key: "profile", icon: User, label: "Profile" },
  { key: "settings", icon: Settings, label: "Settings" },
];

export const smoothLayoutTransition = {
  duration: 0.3,
  ease: [0.22, 1, 0.36, 1], // iOS fluid cubic-bezier
};

export default function Sidebar({
  activeSection,
  sidebarOpen,
  setSidebarOpen,
  onNavigate,
  onUploadClick,
}) {
  const [isDesktop, setIsDesktop] = useState(false);
  const [isMobileMinimized, setIsMobileMinimized] = useState(false);
  const documents = useDocumentStore((state) => state.documents) || [];
  const readyDocCount = documents.filter(
    (d) => d.status === "ready" || d.status === "completed" || !d.status
  ).length;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const syncViewport = () => setIsDesktop(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

  const handleMobileNavigate = (key) => {
    onNavigate(key);
    setIsMobileMinimized(true);
  };

  return (
    <>
      {/* ========================================================= */}
      {/* DESKTOP FLOATING LIQUID GLASS SIDEBAR RAIL                */}
      {/* ========================================================= */}
      <aside className="hidden lg:block fixed left-0 top-0 bottom-0 z-40 p-3 select-none pointer-events-none">
        <motion.div
          initial={false}
          animate={{ width: sidebarOpen ? 256 : 68 }}
          transition={smoothLayoutTransition}
          style={{ willChange: "width" }}
          className="relative h-full liquid-glass-pill rounded-[26px] flex flex-col justify-between shadow-2xl pointer-events-auto py-4 px-2.5 overflow-visible"
        >
          {/* Floating Edge Chevron Toggle Pill */}
          {setSidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="absolute -right-3 top-8 z-50 w-6 h-6 rounded-full liquid-glass-button flex items-center justify-center text-text-secondary hover:text-text-primary transition-all focus:outline-none cursor-pointer shadow-md active:scale-95"
              aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            >
              <motion.div
                animate={{ rotate: sidebarOpen ? 0 : 180 }}
                transition={smoothLayoutTransition}
                className="flex items-center justify-center"
              >
                <ChevronLeft size={13} strokeWidth={2.4} />
              </motion.div>
            </button>
          )}

          {/* TOP SECTION: BRAND IDENTITY */}
          <div className="shrink-0">
            <div className="relative flex items-center h-12 w-full px-1">
              <div
                className={`flex items-center gap-3 w-full cursor-pointer ${
                  !sidebarOpen ? "justify-center" : ""
                }`}
                onClick={() => onNavigate("chat")}
              >
                {/* Brand Logo Shield */}
                <div className="relative w-11 h-11 shrink-0 flex items-center justify-center rounded-2xl liquid-glass-card shadow-sm group">
                  <Image
                    src="/favicon/logo.png"
                    alt="NexusNode AI"
                    width={22}
                    height={22}
                    className="object-contain transition-transform duration-300 group-hover:scale-105"
                    style={{ width: "auto", height: "auto" }}
                    priority
                  />
                  <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-surface rounded-full shadow-xs" />
                </div>

                {/* Brand Title & Subtitle */}
                <AnimatePresence initial={false}>
                  {sidebarOpen && (
                    <motion.div
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -6 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="whitespace-nowrap overflow-hidden flex flex-col justify-center"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-[14px] font-black tracking-tight text-text-primary leading-none">
                          NexusNode
                        </span>
                        <span className="text-[14px] font-black tracking-tight text-accent leading-none">
                          AI
                        </span>
                      </div>
                      <span className="text-[10px] font-medium text-text-muted mt-1 leading-none">
                        Document AI
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Subtle Specular Divider */}
            <div className="mt-3.5 px-1">
              <div className="h-px bg-border-subtle" />
            </div>
          </div>

          {/* MIDDLE SECTION: MAIN NAVIGATION */}
          <nav className="flex-1 mt-4 flex flex-col gap-1.5 overflow-y-auto no-scrollbar">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.key;
              const isDocs = item.key === "documents";

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onNavigate(item.key)}
                  title={!sidebarOpen ? item.label : undefined}
                  className={`group relative w-full h-11 rounded-2xl flex items-center transition-all duration-160 ease-out outline-none cursor-pointer active:scale-[0.98] ${
                    active
                      ? "bg-accent text-accent-fg shadow-md font-semibold"
                      : "text-text-secondary hover:text-text-primary hover:bg-surface-elevated font-medium"
                  }`}
                >
                  {/* Icon Frame */}
                  <div className="relative z-10 w-[48px] h-11 shrink-0 flex items-center justify-center">
                    <Icon
                      size={18}
                      strokeWidth={active ? 2.3 : 1.9}
                      className={`transition-transform duration-150 ${
                        active ? "scale-105" : "group-hover:scale-105"
                      }`}
                    />
                  </div>

                  {/* Navigation Label & Count Badge */}
                  <AnimatePresence initial={false}>
                    {sidebarOpen && (
                      <motion.div
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -6 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                        className="relative z-10 flex-1 flex items-center justify-between pr-3 whitespace-nowrap overflow-hidden text-left"
                      >
                        <span className="text-[13px] tracking-tight truncate">
                          {item.label}
                        </span>

                        {isDocs && readyDocCount > 0 && (
                          <span
                            className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              active
                                ? "bg-white/20 text-white"
                                : "bg-surface border border-border-subtle text-text-muted"
                            }`}
                          >
                            {readyDocCount}
                          </span>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </button>
              );
            })}
          </nav>

          {/* BOTTOM SECTION: QUICK ACTION CARD OR ORB + LOGOUT */}
          <div className="shrink-0 pt-3 border-t border-border-subtle flex flex-col gap-2">
            {sidebarOpen ? (
              <div className="liquid-glass-card rounded-2xl p-3 flex flex-col gap-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-text-primary">
                    Upload New PDF
                  </span>
                  <span className="text-[9px] font-mono text-text-muted">
                    ≤50MB
                  </span>
                </div>
                <p className="text-[10px] text-text-muted leading-tight">
                  Supports research papers, textbooks, and notes.
                </p>
                <button
                  type="button"
                  onClick={onUploadClick}
                  className="w-full py-2 px-3 rounded-xl bg-accent text-accent-fg text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Plus size={14} strokeWidth={2.5} />
                  <span>Choose PDF</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onUploadClick}
                title="Upload New PDF"
                className="w-11 h-11 mx-auto rounded-2xl bg-accent text-accent-fg flex items-center justify-center shadow-md hover:opacity-95 active:scale-[0.97] transition-all cursor-pointer"
              >
                <Plus size={18} strokeWidth={2.5} />
              </button>
            )}

            {/* Logout Button */}
            <button
              type="button"
              onClick={() => onNavigate("signout")}
              title={!sidebarOpen ? "Log Out" : undefined}
              className="group relative w-full h-10 rounded-xl flex items-center outline-none text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer active:scale-[0.98]"
            >
              <div className="w-[48px] h-10 shrink-0 flex items-center justify-center">
                <LogOut
                  size={16}
                  strokeWidth={2}
                  className="group-hover:-translate-x-0.5 transition-transform"
                />
              </div>

              <AnimatePresence initial={false}>
                {sidebarOpen && (
                  <motion.div
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="flex-1 text-left whitespace-nowrap overflow-hidden pr-3"
                  >
                    <span className="text-[12px] font-semibold tracking-tight">
                      Log Out
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </button>
          </div>
        </motion.div>
      </aside>

      {/* ========================================================= */}
      {/* MOBILE FLOATING LIQUID GLASS DOCK                         */}
      {/* ========================================================= */}
      <motion.div
        animate={{ y: isMobileMinimized ? "calc(100% - 14px)" : 0 }}
        transition={smoothLayoutTransition}
        className="lg:hidden fixed bottom-4 inset-x-3.5 z-50 overflow-visible"
      >
        <div className="relative liquid-glass-pill rounded-2xl p-1.5 shadow-2xl">
          {/* Minimize / Expand Indicator Handle */}
          <button
            type="button"
            onClick={() => setIsMobileMinimized(!isMobileMinimized)}
            className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-2.5 py-1 liquid-glass-button rounded-full shadow-sm text-text-secondary hover:text-text-primary transition-transform active:scale-[0.98] flex items-center justify-center cursor-pointer"
            aria-label={isMobileMinimized ? "Expand Menu" : "Minimize Menu"}
          >
            <motion.div
              animate={{ rotate: isMobileMinimized ? 180 : 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            >
              <ChevronUp size={11} strokeWidth={2.5} />
            </motion.div>
          </button>

          <div className="flex items-center justify-between w-full h-12 px-1">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.key;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleMobileNavigate(item.key)}
                  className={`relative flex-1 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-[0.98] ${
                    active
                      ? "text-accent-fg bg-accent shadow-md font-semibold"
                      : "text-text-muted hover:text-text-primary hover:bg-surface-elevated"
                  }`}
                >
                  <Icon
                    size={18}
                    strokeWidth={active ? 2.3 : 1.9}
                    className="relative z-10"
                  />
                </button>
              );
            })}

            <div className="w-px h-5 bg-border-subtle mx-1" />

            <button
              type="button"
              onClick={() => handleMobileNavigate("signout")}
              className="relative w-10 h-10 rounded-xl flex items-center justify-center text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer active:scale-[0.98]"
              title="Log Out"
            >
              <LogOut size={17} strokeWidth={2} />
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
}
