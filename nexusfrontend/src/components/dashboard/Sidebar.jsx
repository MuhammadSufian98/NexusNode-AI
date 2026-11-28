"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import {
  LayoutDashboard,
  MessageSquare,
  FileText,
  User,
  LogOut,
  PanelLeft,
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
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1],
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
    <aside className="hidden lg:block fixed left-0 top-0 bottom-0 z-40 bg-sidebar border-r border-border-subtle select-none">
      <motion.div
        initial={false}
        animate={{ width: sidebarOpen ? 256 : 64 }}
        transition={smoothLayoutTransition}
        style={{ willChange: "width" }}
        className="relative h-full flex flex-col justify-between overflow-hidden"
      >
        {/* TOP SECTION: BRAND IDENTITY & TOGGLE */}
        <div className="shrink-0 p-3 pb-2 border-b border-border-subtle">
          <div className="flex items-center justify-between h-10 w-full px-1">
            <div
              className={`flex items-center gap-2.5 cursor-pointer min-w-0 ${
                !sidebarOpen ? "justify-center w-full" : ""
              }`}
              onClick={() => {
                if (!sidebarOpen) setSidebarOpen(true);
                else onNavigate("overview");
              }}
              title={!sidebarOpen ? "Expand sidebar" : undefined}
            >
              {/* Clean Geometric Logo */}
              <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg bg-surface border border-border-subtle group">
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
              {sidebarOpen && (
                <div className="whitespace-nowrap overflow-hidden flex items-center gap-1.5">
                  <span className="text-[13.5px] font-bold tracking-tight text-text-primary">
                    NexusNode
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-surface border border-border-subtle text-accent font-semibold">
                    AI
                  </span>
                </div>
              )}
            </div>

            {/* Collapse / Expand Toggle Button */}
            {sidebarOpen && setSidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <PanelLeft size={16} />
              </button>
            )}
          </div>
        </div>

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
                onClick={() => onNavigate(item.key)}
                title={!sidebarOpen ? item.label : undefined}
                className={`group relative w-full h-10 rounded-lg flex items-center transition-all duration-150 outline-none cursor-pointer ${
                  active
                    ? "bg-surface-elevated text-text-primary font-semibold"
                    : "text-text-secondary hover:text-text-primary hover:bg-surface-elevated/60 font-medium"
                }`}
              >
                {/* Active Indicator Bar */}
                {active && (
                  <span className="absolute left-1.5 top-1/2 -translate-y-1/2 w-1 h-4 rounded-full bg-accent" />
                )}

                {/* Nav Icon */}
                <div className="w-12 h-10 shrink-0 flex items-center justify-center">
                  <Icon
                    size={17}
                    strokeWidth={active ? 2.2 : 1.8}
                    className={`transition-colors ${
                      active ? "text-accent" : "text-text-muted group-hover:text-text-primary"
                    }`}
                  />
                </div>

                {/* Nav Label & Ready Count */}
                {sidebarOpen && (
                  <div className="flex-1 flex items-center justify-between pr-3 whitespace-nowrap overflow-hidden text-left">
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
        <div className="shrink-0 p-2.5 border-t border-border-subtle relative">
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
            <div className="rounded-lg p-1 bg-surface border border-border-subtle flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-md p-1.5 hover:bg-surface-elevated transition-colors cursor-pointer"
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
                className="w-8 h-8 rounded-md shrink-0 flex items-center justify-center text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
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
                className="w-8 h-8 rounded-md flex items-center justify-center text-text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                title="Log out"
                aria-label="Log out"
              >
                <LogOut size={14} />
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </aside>
  );
}
