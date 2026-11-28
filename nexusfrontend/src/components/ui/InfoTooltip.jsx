"use client";

import React, { useState, useRef, useEffect } from "react";
import { Info } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

export function InfoTooltip({ text, side = "top", className = "" }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  return (
    <span
      ref={containerRef}
      className={`relative inline-flex items-center ml-1.5 align-middle select-none ${className}`}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={() => setIsOpen(false)}
    >
      <button
        type="button"
        aria-label="More information"
        className="w-4 h-4 rounded-full inline-flex items-center justify-center text-text-muted hover:text-accent transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
      >
        <Info size={13} strokeWidth={2.2} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: side === "top" ? 4 : -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: side === "top" ? 2 : -2 }}
            transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
            role="tooltip"
            className={`absolute z-50 w-64 max-w-xs p-2.5 rounded-xl liquid-glass-card text-[12px] font-normal leading-relaxed text-text-primary shadow-xl pointer-events-none ${
              side === "top"
                ? "bottom-full left-1/2 -translate-x-1/2 mb-2"
                : side === "bottom"
                ? "top-full left-1/2 -translate-x-1/2 mt-2"
                : side === "right"
                ? "left-full top-1/2 -translate-y-1/2 ml-2"
                : "right-full top-1/2 -translate-y-1/2 mr-2"
            }`}
          >
            {text}
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

export default InfoTooltip;
