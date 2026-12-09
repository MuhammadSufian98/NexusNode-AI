"use client";

import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import {
  LayoutDashboard,
  MessageSquare,
  FileText,
  Settings,
  User,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { useDocumentStore, useAuth } from "@/store";
import { ProfileAccountMenu } from "@/components/ui/ProfileAccountMenu";

const sidebarItems = [
  { key: "overview", icon: LayoutDashboard, label: "Overview" },
  { key: "chat", icon: MessageSquare, label: "AI Chat" },
  { key: "documents", icon: FileText, label: "My Documents" },
  { key: "settings", icon: Settings, label: "Settings" },
];

export const smoothLayoutTransition = {
  type: "spring",
  stiffness: 340,
  damping: 32,
};

const EMPTY_ARRAY = [];

function SidebarBody({
  activeSection,
  sidebarOpen,
  setSidebarOpen,
  onNavigate,
  onLogout,
  isMobile = false,
}) {
  const { user } = useAuth();
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileTriggerRef = useRef(null);
  const rawDocuments = useDocumentStore((state) => state.documents);
  const documents = rawDocuments || EMPTY_ARRAY;
  const readyDocCount = documents.filter(
    (d) => d.status === "ready" || d.status === "completed" || !d.status
  ).length;

  const handleLogoutAction = () => {
    if (onLogout) {
      onLogout();
    } else {
      onNavigate("signout");
    }
  };

  const isCollapsed = !sidebarOpen && !isMobile;

  return (
    <div className="relative h-full w-full flex flex-col justify-between bg-sidebar rounded-2xl">
      {/* TOP SECTION: PINNED FIXED-HEIGHT HEADER ROW (h-14) */}
      <div className="h-14 shrink-0 px-2.5 border-b border-border-subtle flex items-center">
        <div className="flex items-center justify-between gap-2 w-full min-w-0">
          <button
            type="button"
            onClick={() => {
              onNavigate("overview");
              if (isMobile) setSidebarOpen(false);
            }}
            className="flex items-center gap-2.5 cursor-pointer min-w-0 px-1.5 text-left"
            title="Go to Overview"
          >
            <div className="w-10 h-9 shrink-0 flex items-center justify-center rounded-lg bg-surface border border-border-subtle shadow-2xs">
              <Image
                src="/favicon/logo.png"
                alt="NexusNode AI"
                width={20}
                height={20}
                className="object-contain"
                style={{ width: "auto", height: "auto" }}
                priority
              />
            </div>

            <AnimatePresence initial={false}>
              {!isCollapsed && (
                <motion.div
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: "auto" }}
                  exit={{ opacity: 0, width: 0 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="whitespace-nowrap overflow-hidden flex items-center gap-1.5"
                >
                  <span className="text-[13.5px] font-bold tracking-tight text-text-primary">
                    NexusNode
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-surface border border-border-subtle text-[#D95D39] font-semibold">
                    AI
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </button>

          {isMobile && (
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="min-w-[40px] min-h-[40px] -mr-1 rounded-xl flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer"
              title="Close sidebar"
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* MIDDLE SECTION: MAIN NAVIGATION WITH ZERO-SHIFT ICON COLUMN */}
      <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto overflow-x-hidden no-scrollbar">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const active =
            activeSection === item.key ||
            (item.key === "overview" && activeSection === "dashboard");
          const isDocs = item.key === "documents";

          return (
            <motion.button
              key={item.key}
              type="button"
              whileHover={{ x: isCollapsed ? 0 : 2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.14, ease: "easeOut" }}
              data-tour-target={item.key === "chat" ? "nav-chat" : undefined}
              onClick={() => {
                onNavigate(item.key);
                if (isMobile) setSidebarOpen(false);
              }}
              title={isCollapsed ? item.label : undefined}
              aria-label={item.label}
              className={`group relative w-full h-10 px-1.5 rounded-xl flex items-center gap-2 outline-none cursor-pointer transition-colors duration-150 ${
                active
                  ? "text-[#D95D39] font-semibold"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface-elevated/60 font-medium"
              }`}
            >
              {/* Shared-Element Active Highlight Pill */}
              {active && (
                <motion.span
                  layoutId={
                    isMobile ? "sidebar-active-pill-mobile" : "sidebar-active-pill"
                  }
                  transition={smoothLayoutTransition}
                  className="absolute inset-0 rounded-xl bg-[#D95D39]/12 border border-[#D95D39]/25 pointer-events-none"
                />
              )}

              {/* Active Left Indicator Bar (absolute so icon column never shifts) */}
              {active && (
                <span className="absolute left-0.5 top-1/2 -translate-y-1/2 z-10 w-1 h-4 rounded-full bg-[#D95D39] pointer-events-none" />
              )}

              {/* Nav Icon — locked w-10 column so horizontal coordinate never shifts */}
              <span className="relative z-10 w-10 h-10 shrink-0 flex items-center justify-center">
                <Icon
                  size={17}
                  strokeWidth={active ? 2.2 : 1.8}
                  className={`transition-colors ${
                    active
                      ? "text-[#D95D39]"
                      : "text-text-muted group-hover:text-text-primary"
                  }`}
                />
              </span>

              {/* Cross-fading Nav Label & Ready Count */}
              <AnimatePresence initial={false}>
                {!isCollapsed && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="relative z-10 flex-1 flex items-center justify-between pr-1 whitespace-nowrap overflow-hidden text-left min-w-0"
                  >
                    <span className="text-xs tracking-tight truncate">
                      {item.label}
                    </span>

                    {isDocs && readyDocCount > 0 && (
                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-surface border border-border-subtle text-text-muted shrink-0">
                        {readyDocCount}
                      </span>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Crisp Hover Tooltip When Collapsed */}
              {isCollapsed && (
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 fixed left-[84px] z-[90] px-2.5 py-1 rounded-lg bg-[#1C1917] text-[#FAF9F6] text-[11px] font-semibold shadow-lg whitespace-nowrap border border-white/10">
                  {item.label}
                </span>
              )}
            </motion.button>
          );
        })}
      </nav>

      {/* BOTTOM SECTION: UNIFIED ACCOUNT BAR */}
      <div className="mt-auto shrink-0 p-2.5 border-t border-border-subtle relative z-50">
        <ProfileAccountMenu
          isOpen={isProfileMenuOpen}
          onClose={() => setIsProfileMenuOpen(false)}
          triggerRef={profileTriggerRef}
          user={user}
          onNavigate={(page) => {
            setIsProfileMenuOpen(false);
            onNavigate(page);
            if (isMobile) setSidebarOpen(false);
          }}
          onLogout={() => {
            setIsProfileMenuOpen(false);
            handleLogoutAction();
          }}
          align={sidebarOpen || isMobile ? "bottom-left" : "bottom-stacked"}
        />

        {sidebarOpen || isMobile ? (
          <div className="rounded-xl p-1 bg-surface border border-border-subtle flex items-center justify-between gap-1">
            <button
              ref={profileTriggerRef}
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setIsProfileMenuOpen((prev) => !prev);
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-lg p-1.5 hover:bg-surface-elevated transition-colors cursor-pointer min-h-[44px] lg:min-h-0"
              aria-label="User Account"
              aria-expanded={isProfileMenuOpen}
            >
              <div className="w-7 h-7 rounded-full bg-accent-soft text-[#D95D39] border border-[#D95D39]/20 flex items-center justify-center relative overflow-hidden shrink-0">
                {user?.avatarUrl || user?.avatar ? (
                  <Image
                    src={user.avatarUrl || user.avatar}
                    alt={user.name || "User"}
                    fill
                    sizes="28px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <User size={14} />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-text-primary truncate leading-tight">
                  {user?.full_name || user?.name || user?.email?.split("@")[0] || "Researcher"}
                </p>
                <p className="text-[10px] text-text-muted truncate leading-tight font-mono">
                  {user?.email || "Account"}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleLogoutAction}
              className="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
              aria-label="Log out"
              title="Log out"
            >
              <LogOut size={14} />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              ref={profileTriggerRef}
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setIsProfileMenuOpen((prev) => !prev);
              }}
              className="w-8 h-8 rounded-full bg-accent-soft text-[#D95D39] border border-[#D95D39]/20 flex items-center justify-center relative overflow-hidden hover:opacity-90 cursor-pointer"
              title={user?.full_name || "Profile & Settings"}
              aria-expanded={isProfileMenuOpen}
            >
              {user?.avatarUrl || user?.avatar ? (
                <Image
                  src={user.avatarUrl || user.avatar}
                  alt={user.name || "User"}
                  fill
                  sizes="32px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <User size={15} />
              )}
            </button>

            <button
              type="button"
              onClick={handleLogoutAction}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Log out"
              aria-label="Log out"
            >
              <LogOut size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Sidebar({
  activeSection,
  sidebarOpen,
  setSidebarOpen,
  onNavigate,
  onLogout,
}) {
  return (
    <>
      {/* Desktop Floating Rounded Sidebar Card (264px <-> 72px Spring Physics) */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarOpen ? 264 : 72 }}
        transition={smoothLayoutTransition}
        style={{ willChange: "width" }}
        className="hidden lg:flex relative z-40 h-full shrink-0 rounded-2xl border border-border-subtle bg-sidebar shadow-xs select-none"
      >
        <div className="h-full w-full rounded-2xl">
          <SidebarBody
            activeSection={activeSection}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
            onNavigate={onNavigate}
            onLogout={onLogout}
          />
        </div>

        {/* Edge Collapse / Expand Toggle Button */}
        {setSidebarOpen && (
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            className="absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-6 h-10 rounded-full bg-surface border border-border-subtle shadow-sm flex items-center justify-center text-text-muted hover:text-[#D95D39] hover:border-[#D95D39]/40 transition-colors cursor-pointer active:scale-95"
          >
            {sidebarOpen ? <ChevronLeft size={13} /> : <ChevronRight size={13} />}
          </button>
        )}
      </motion.aside>

      {/* Mobile & Tablet Slide-Over Drawer (< 1024px) */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-[100] lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-[#1C1917]/45 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={smoothLayoutTransition}
              className="relative z-10 w-[272px] max-w-[85vw] h-full p-2.5"
            >
              <div className="h-full w-full rounded-2xl border border-border-subtle bg-sidebar shadow-2xl">
                <SidebarBody
                  activeSection={activeSection}
                  sidebarOpen
                  setSidebarOpen={setSidebarOpen}
                  onNavigate={onNavigate}
                  onLogout={onLogout}
                  isMobile
                />
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
