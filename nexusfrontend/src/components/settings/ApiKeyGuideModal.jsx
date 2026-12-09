"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, ExternalLink, ShieldCheck, KeyRound, ChevronLeft, ChevronRight } from "lucide-react";
import { BYOK_PROVIDERS } from "@/lib/byokProviders";

const slideVariants = {
  enter: (direction) => ({
    x: direction >= 0 ? 48 : -48,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
  },
  exit: (direction) => ({
    x: direction >= 0 ? -48 : 48,
    opacity: 0,
    transition: { duration: 0.16, ease: "easeIn" },
  }),
};

export default function ApiKeyGuideModal({
  isOpen,
  onClose,
  initialProvider = "groq",
}) {
  const initialIdx = Math.max(
    0,
    BYOK_PROVIDERS.findIndex((p) => p.id === initialProvider)
  );
  const [activeIndex, setActiveIndex] = useState(initialIdx);
  const [direction, setDirection] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const provider = BYOK_PROVIDERS[activeIndex] || BYOK_PROVIDERS[0];

  const selectIndex = (nextIdx) => {
    if (nextIdx === activeIndex) return;
    setDirection(nextIdx > activeIndex ? 1 : -1);
    setActiveIndex(nextIdx);
  };

  const handlePrev = () => {
    const nextIdx = (activeIndex - 1 + BYOK_PROVIDERS.length) % BYOK_PROVIDERS.length;
    setDirection(-1);
    setActiveIndex(nextIdx);
  };

  const handleNext = () => {
    const nextIdx = (activeIndex + 1) % BYOK_PROVIDERS.length;
    setDirection(1);
    setActiveIndex(nextIdx);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to Get Your API Key"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-surface border border-border-subtle shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-accent-soft border border-accent/25 flex items-center justify-center text-accent shrink-0">
              <KeyRound size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-text-primary leading-tight">
                How to Get Your API Key
              </h2>
              <p className="text-[11px] text-text-muted">
                4-provider walkthrough for Bring Your Own Key (BYOK)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close API Key Guide"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Sliding Provider Tabs */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-surface-elevated border border-border-subtle">
            {BYOK_PROVIDERS.map((p, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectIndex(idx)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    isActive
                      ? "bg-surface text-accent border border-accent/30 shadow-xs"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-75">{p.short}</span>
                  <span className="truncate">{p.name.split(" ").pop()}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Animated Sliding Walkthrough Content */}
        <div className="px-5 py-5 overflow-hidden min-h-[245px]">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={provider.id}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent">
                    Provider {activeIndex + 1} of {BYOK_PROVIDERS.length}
                  </span>
                  <h3 className="text-base font-bold text-text-primary mt-0.5">
                    {provider.name}
                  </h3>
                </div>

                <a
                  href={provider.consoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-accent-fg text-xs font-semibold hover:opacity-95 active:scale-[0.98] transition-all shadow-xs shrink-0"
                >
                  <span>{provider.consoleLabel}</span>
                  <ExternalLink size={13} />
                </a>
              </div>

              <ol className="space-y-2.5">
                {provider.steps.map((stepText, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated/70 border border-border-subtle"
                  >
                    <span className="w-6 h-6 rounded-lg bg-accent-soft border border-accent/25 text-accent font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      0{idx + 1}
                    </span>
                    <p className="text-xs text-text-secondary leading-relaxed pt-0.5">
                      {stepText}
                    </p>
                  </li>
                ))}
              </ol>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Security Note & Carousel Controls */}
        <div className="px-5 py-4 bg-surface-elevated/50 border-t border-border-subtle space-y-3">
          <div className="flex items-start gap-2 text-[11px] text-text-secondary leading-relaxed">
            <ShieldCheck size={15} className="text-emerald-500 shrink-0 mt-0.5" />
            <p>
              Your key is encrypted with AES-256-GCM at rest and never exposed in browser storage. Platform daily tokens are paused while your key is active.
            </p>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={handlePrev}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border-subtle bg-surface hover:bg-surface-elevated text-xs font-semibold text-text-primary cursor-pointer"
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-1.5">
              {BYOK_PROVIDERS.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`Select ${p.name}`}
                  onClick={() => selectIndex(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex ? "w-5 bg-accent" : "w-1.5 bg-border-subtle"
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border-subtle bg-surface hover:bg-surface-elevated text-xs font-semibold text-text-primary cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
