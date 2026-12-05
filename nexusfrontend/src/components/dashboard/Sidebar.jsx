"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import {
  LayoutDashboard,
  MessageSquare,
  FileText,
  GraduationCap,
  User,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { useDocumentStore, useAuth } from "@/store";
import { ProfileAccountMenu } from "@/components/ui/ProfileAccountMenu";

// 3 Core Workspace Destinations
const sidebarItems = [
  { key: "overview", icon: LayoutDashboard, label: "Overview" },
  { key: "chat", icon: MessageSquare, label: "AI Chat" },
  { key: "studio", icon: GraduationCap, label: "Study Studio" },
  { key: "documents", icon: FileText, label: "My Documents" },
];

export const smoothLayoutTransition = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1],
};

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
  const documents = useDocumentStore((state) => state.documents) || [];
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
    <div className="relative h-full w-full flex flex-col justify-between overflow-hidden bg-sidebar">
      {/* TOP SECTION: PINNED FIXED-HEIGHT HEADER ROW (h-14) */}
      <div className="h-14 shrink-0 px-3 border-b border-border-subtle flex items-center">
        <div
          className={`flex items-center w-full min-w-0 ${
            isCollapsed ? "justify-center" : "justify-between gap-2"
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onNavigate("overview");
              if (isMobile) setSidebarOpen(false);
            }}
            className="flex items-center gap-2.5 cursor-pointer min-w-0 text-left"
            title="Go to Overview"
          >
            {/* Clean Geometric Logo — locked at fixed height in h-14 header */}
            <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg bg-surface border border-border-subtle">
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

            {/* Brand Wordmark */}
            {!isCollapsed && (
              <div className="whitespace-nowrap overflow-hidden flex items-center gap-1.5">
                <span className="text-[13.5px] font-bold tracking-tight text-text-primary">
                  NexusNode
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-surface border border-border-subtle text-accent font-semibold">
                  AI
                </span>
              </div>
            )}
          </button>

          {/* Collapse / Mobile Close Toggle Button */}
          {isMobile ? (
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer"
              title="Close sidebar"
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          ) : (
            !isCollapsed &&
            setSidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer shrink-0"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose size={16} />
              </button>
            )
          )}
        </div>
      </div>

      {/* Expand Button Below Header Divider When Collapsed */}
      {isCollapsed && setSidebarOpen && (
        <div className="shrink-0 pt-2">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="h-10 w-10 mx-auto rounded-xl border border-border-subtle bg-surface hover:bg-surface-elevated flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen size={16} />
          </button>
        </div>
      )}

      {/* MIDDLE SECTION: MAIN NAVIGATION */}
      <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto no-scrollbar">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.key;
          const isDocs = item.key === "documents";

          return (
            <button
              key={item.key}
              type="button"
              data-nexo-target={item.key === "studio" ? "study-studio" : undefined}
              onClick={() => {
                onNavigate(item.key);
                if (isMobile) setSidebarOpen(false);
              }}
              title={isCollapsed ? item.label : undefined}
              className={`group relative w-full h-10 px-3.5 rounded-xl flex items-center gap-3 transition-colors duration-150 outline-none cursor-pointer ${
                active
                  ? "bg-surface-elevated text-text-primary font-semibold"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface-elevated/60 font-medium"
              }`}
            >
              {/* Active Indicator Bar */}
              {active && (
                <span className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-4 rounded-full bg-accent" />
              )}

              {/* Nav Icon — fixed w-5 h-5 shrink-0 for zero shift on toggle */}
              <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                <Icon
                  size={17}
                  strokeWidth={active ? 2.2 : 1.8}
                  className={`transition-colors ${
                    active ? "text-accent" : "text-text-muted group-hover:text-text-primary"
                  }`}
                />
              </span>

              {/* Nav Label & Ready Count */}
              {!isCollapsed && (
                <div className="flex-1 flex items-center justify-between pr-1 whitespace-nowrap overflow-hidden text-left">
                  <span className="text-xs tracking-tight truncate">
                    {item.label}
                  </span>

                  {isDocs && readyDocCount > 0 && (
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-surface border border-border-subtle text-text-muted">
                      {readyDocCount}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </nav>

      {/* BOTTOM SECTION: UNIFIED ACCOUNT BAR */}
      <div className="mt-auto shrink-0 p-2.5 border-t border-border-subtle relative">
        <ProfileAccountMenu
          isOpen={isProfileMenuOpen}
          onClose={() => setIsProfileMenuOpen(false)}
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
              type="button"
              onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-lg p-1.5 hover:bg-surface-elevated transition-colors cursor-pointer min-h-[44px] lg:min-h-0"
              aria-label="User Account"
            >
              <div className="w-7 h-7 rounded-full bg-accent-soft text-accent border border-accent/20 flex items-center justify-center relative overflow-hidden shrink-0">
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
              type="button"
              onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
              className="w-8 h-8 rounded-full bg-accent-soft text-accent border border-accent/20 flex items-center justify-center relative overflow-hidden hover:opacity-90 cursor-pointer"
              title={user?.full_name || "Profile & Settings"}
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
      {/* Desktop Floating Rounded Sidebar Card */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarOpen ? 256 : 68 }}
        transition={smoothLayoutTransition}
        style={{ willChange: "width" }}
        className="hidden lg:flex h-full shrink-0 rounded-2xl border border-border-subtle bg-sidebar shadow-xs overflow-hidden select-none"
      >
        <SidebarBody
          activeSection={activeSection}
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          onNavigate={onNavigate}
          onLogout={onLogout}
        />
      </motion.aside>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-[100] lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={smoothLayoutTransition}
              className="relative z-10 w-72 max-w-[85vw] h-full p-2.5"
            >
              <div className="h-full w-full rounded-2xl border border-border-subtle bg-sidebar shadow-2xl overflow-hidden">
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
