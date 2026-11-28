"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import {
  LayoutDashboard,
  MessageSquare,
  FileText,
  User,
  LogOut,
  ChevronLeft,
} from "lucide-react";
import { useDocumentStore, useAuth } from "@/store";
import { ProfileAccountMenu } from "@/components/ui/ProfileAccountMenu";

// 3 Core Workspace Destinations
const sidebarItems = [
  { key: "overview", icon: LayoutDashboard, label: "Overview" },
  { key: "chat", icon: MessageSquare, label: "AI Chat" },
  { key: "documents", icon: FileText, label: "My Documents" },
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
  onLogout,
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

  return (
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
              onClick={() => onNavigate("overview")}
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

        {/* MIDDLE SECTION: MAIN NAVIGATION (3 DESTINATIONS) */}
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

        {/* BOTTOM SECTION: UNIFIED PROFILE + LOGOUT FOOTER */}
        <div className="shrink-0 pt-3 border-t border-border-subtle relative">
          {/* Reusable Profile & Settings Account Menu Popover */}
          <ProfileAccountMenu
            isOpen={isProfileMenuOpen}
            onClose={() => setIsProfileMenuOpen(false)}
            user={user}
            onNavigate={(page) => {
              setIsProfileMenuOpen(false);
              onNavigate(page);
            }}
            onLogout={() => {
              setIsProfileMenuOpen(false);
              handleLogoutAction();
            }}
            align={sidebarOpen ? "bottom-left" : "bottom-stacked"}
          />

          {sidebarOpen ? (
            /* EXPANDED: Unified Pill / Card Container */
            <div className="rounded-2xl p-1.5 bg-surface-elevated/70 border border-border-subtle flex items-center justify-between gap-1.5 shadow-xs">
              {/* Left Clickable User Region */}
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl p-1.5 hover:bg-surface transition-colors cursor-pointer active:scale-[0.98]"
                aria-label="User Account and Settings"
                aria-expanded={isProfileMenuOpen}
              >
                <div className="w-[34px] h-[34px] rounded-full bg-accent text-accent-fg flex items-center justify-center relative overflow-hidden shrink-0 shadow-xs">
                  {user?.avatarUrl || user?.avatar ? (
                    <Image
                      src={user.avatarUrl || user.avatar}
                      alt={user.name || "User"}
                      fill
                      sizes="34px"
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <User size={16} />
                  )}
                  <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 border border-surface shadow-xs" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-text-primary truncate leading-tight">
                    {user?.full_name || user?.name || user?.email?.split("@")[0] || "Researcher"}
                  </p>
                  <p className="text-[10px] text-text-muted truncate mt-0.5 leading-tight font-mono">
                    {user?.email || "Account & Settings"}
                  </p>
                </div>
              </button>

              {/* Right Dedicated Logout Button */}
              <button
                type="button"
                onClick={handleLogoutAction}
                className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer active:scale-95"
                aria-label="Log out"
                title="Log out"
              >
                <LogOut size={16} strokeWidth={2} />
              </button>
            </div>
          ) : (
            /* COLLAPSED: Stacked Avatar Button on top, Logout icon below */
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="w-[38px] h-[38px] rounded-full bg-accent text-accent-fg flex items-center justify-center relative overflow-hidden shadow-xs hover:opacity-95 active:scale-95 transition-all cursor-pointer"
                title={user?.full_name || user?.name || "Profile & Settings"}
                aria-label="User profile and settings"
                aria-expanded={isProfileMenuOpen}
              >
                {user?.avatarUrl || user?.avatar ? (
                  <Image
                    src={user.avatarUrl || user.avatar}
                    alt={user.name || "User"}
                    fill
                    sizes="38px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <User size={18} />
                )}
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border border-surface shadow-xs" />
              </button>

              <button
                type="button"
                onClick={handleLogoutAction}
                className="w-[38px] h-[38px] rounded-xl flex items-center justify-center text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer active:scale-95"
                title="Log out"
                aria-label="Log out"
              >
                <LogOut size={16} strokeWidth={2} />
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </aside>
  );
}
