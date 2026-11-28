"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Compass,
  X,
  LayoutDashboard,
  MessageSquare,
  FileText,
  User,
} from "lucide-react";

const RADIAL_ITEMS = [
  {
    key: "overview",
    label: "Overview",
    icon: LayoutDashboard,
    angleDeg: 90,
  },
  {
    key: "chat",
    label: "AI Chat",
    icon: MessageSquare,
    angleDeg: 60,
  },
  {
    key: "documents",
    label: "Documents",
    icon: FileText,
    angleDeg: 30,
  },
  {
    key: "profile",
    label: "Profile",
    icon: User,
    angleDeg: 0,
  },
];

const RADIUS_PX = 96;

export function MobileRadialMenu({ activeSection, onNavigate }) {
  const [isOpen, setIsOpen] = useState(false);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleSelect = (key) => {
    onNavigate(key);
    setIsOpen(false);
  };

  return (
    <div className="lg:hidden">
      {/* 1. Backdrop Scrim */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px]"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* 2. Radial Fan Container Anchored at Bottom-Left */}
      <div className="fixed bottom-5 left-5 z-50 select-none">
        {/* Radial Fan Nodes */}
        <AnimatePresence>
          {isOpen &&
            RADIAL_ITEMS.map((item, index) => {
              const Icon = item.icon;
              const active = activeSection === item.key;
              const rad = (item.angleDeg * Math.PI) / 180;
              const targetX = Math.round(RADIUS_PX * Math.cos(rad));
              const targetY = Math.round(-RADIUS_PX * Math.sin(rad));

              return (
                <motion.div
                  key={item.key}
                  initial={{
                    opacity: 0,
                    x: 0,
                    y: 0,
                    scale: 0.4,
                  }}
                  animate={{
                    opacity: 1,
                    x: targetX,
                    y: targetY,
                    scale: 1,
                  }}
                  exit={{
                    opacity: 0,
                    x: 0,
                    y: 0,
                    scale: 0.4,
                  }}
                  transition={{
                    duration: 0.24,
                    delay: index * 0.03,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="absolute bottom-1 left-1 flex items-center gap-2 pointer-events-auto"
                >
                  <button
                    type="button"
                    onClick={() => handleSelect(item.key)}
                    className={`w-11 h-11 rounded-full flex items-center justify-center shadow-xl active:scale-90 transition-transform cursor-pointer border ${
                      active
                        ? "bg-accent text-accent-fg border-accent ring-2 ring-accent/30 shadow-accent/25"
                        : "bg-surface text-text-primary border-border-subtle hover:bg-surface-elevated"
                    }`}
                    aria-label={`Navigate to ${item.label}`}
                  >
                    <Icon size={18} strokeWidth={active ? 2.4 : 2} />
                  </button>

                  {/* Floating Pill Label */}
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold font-mono tracking-tight shadow-md border pointer-events-none whitespace-nowrap ${
                      active
                        ? "bg-accent text-accent-fg border-accent"
                        : "bg-surface/95 text-text-primary border-border-subtle backdrop-blur-sm"
                    }`}
                  >
                    {item.label}
                  </span>
                </motion.div>
              );
            })}
        </AnimatePresence>

        {/* 3. Main Radial Trigger Button */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`w-13 h-13 rounded-full shadow-2xl flex items-center justify-center active:scale-95 transition-transform duration-200 cursor-pointer border relative z-50 ${
            isOpen
              ? "bg-surface text-text-primary border-border-subtle"
              : "bg-accent text-accent-fg border-accent/40 ring-4 ring-accent/20"
          }`}
          aria-label={isOpen ? "Close navigation menu" : "Open radial navigation menu"}
          aria-expanded={isOpen}
        >
          <motion.div
            animate={{ rotate: isOpen ? 90 : 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {isOpen ? (
              <X size={20} strokeWidth={2.4} />
            ) : (
              <Compass size={22} strokeWidth={2.2} />
            )}
          </motion.div>
        </button>
      </div>
    </div>
  );
}

export default MobileRadialMenu;
