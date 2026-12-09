"use client";

import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { User, Settings, LogOut } from "lucide-react";

/**
 * Reusable Profile & Settings Account Menu Popover
 * Shared identically between Sidebar bottom footer and Top Header profile pill
 */
export function ProfileAccountMenu({
  isOpen,
  onClose,
  triggerRef = null,
  user,
  onNavigate,
  onLogout,
  align = "top-right", // "top-right" | "bottom-left" | "bottom-stacked"
}) {
  const menuRef = useRef(null);

  // Close on Escape or click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };

    const handleClickOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        (!triggerRef?.current || !triggerRef.current.contains(e.target))
      ) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose, triggerRef]);

  const userName = user?.full_name || user?.name || user?.email?.split("@")[0] || "Researcher";
  const userEmail = user?.email || "researcher@nexusnode.ai";
  const roleTitle = user?.roleTitle || user?.profession || "Grounded Researcher";

  // Positioning classes based on anchor point
  const positionClasses =
    align === "top-right"
      ? "absolute right-0 top-full mt-2"
      : align === "bottom-stacked"
      ? "absolute left-16 bottom-0"
      : "absolute left-0 bottom-full mb-2";

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={menuRef}
          initial={{
            opacity: 0,
            scale: 0.95,
            y: align.startsWith("bottom") ? -6 : 6,
          }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{
            opacity: 0,
            scale: 0.95,
            y: align.startsWith("bottom") ? -6 : 6,
          }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className={`${positionClasses} w-64 rounded-2xl liquid-glass-card p-2 z-50 shadow-2xl border border-border-subtle flex flex-col gap-1 select-none`}
        >
          {/* User Identity Header Card */}
          <div className="p-3 rounded-xl bg-surface-elevated/80 border border-border-subtle mb-1 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-accent text-accent-fg flex items-center justify-center relative overflow-hidden shrink-0 shadow-xs">
              {user?.avatarUrl || user?.avatar ? (
                <Image
                  src={user.avatarUrl || user.avatar}
                  alt={userName}
                  fill
                  sizes="36px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <User size={16} />
              )}
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border border-surface shadow-xs" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold text-text-primary truncate">
                  {userName}
                </p>
                <span className="font-mono text-[9px] font-bold text-emerald-500 bg-emerald-500/10 px-1 py-0.2 rounded shrink-0">
                  Online
                </span>
              </div>
              <p className="text-[10px] font-mono text-text-muted truncate mt-0.5">
                {userEmail}
              </p>
              <p className="text-[9px] text-text-secondary truncate font-medium">
                {roleTitle}
              </p>
            </div>
          </div>

          {/* Destination: My Profile & Persona */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate("profile");
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-surface-elevated text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer text-left active:scale-[0.98]"
          >
            <div className="w-6 h-6 rounded-lg bg-surface-elevated flex items-center justify-center text-text-muted shrink-0">
              <User size={13} />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="truncate">My Profile & Persona</span>
              <span className="text-[10px] text-text-muted truncate font-normal">
                Credentials & RAG grounding
              </span>
            </div>
          </button>

          {/* Destination: API & Settings */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate("settings");
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-surface-elevated text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer text-left active:scale-[0.98]"
          >
            <div className="w-6 h-6 rounded-lg bg-surface-elevated flex items-center justify-center text-text-muted shrink-0">
              <Settings size={13} />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="truncate">API & Settings</span>
              <span className="text-[10px] text-text-muted truncate font-normal">
                Models, keys & preferences
              </span>
            </div>
          </button>

          <div className="h-px bg-border-subtle my-1" />

          {/* Action: Log Out */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-500/10 text-xs font-semibold text-rose-500 transition-colors cursor-pointer text-left active:scale-[0.98]"
          >
            <div className="w-6 h-6 rounded-lg bg-rose-500/10 flex items-center justify-center text-rose-500 shrink-0">
              <LogOut size={13} />
            </div>
            <div className="flex flex-col min-w-0">
              <span>Log Out</span>
              <span className="text-[10px] text-rose-500/80 truncate font-normal">
                Terminate active session
              </span>
            </div>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default ProfileAccountMenu;
