"use client";

import React, { useEffect, useState, useRef } from "react";
import { Sun, Moon, Palette, Check } from "lucide-react";
import { useThemeStore } from "@/store/themeStore";

const PRESET_OPTIONS = [
  {
    key: "slateIndigo",
    name: "Slate Indigo",
    desc: "Precision Blue",
    darkAccent: "#60A5FA",
    lightAccent: "#2563EB",
    secondary: "#38BDF8",
  },
  {
    key: "claudeTerracotta",
    name: "Claude Terracotta",
    desc: "Warm Editorial",
    darkAccent: "#E07A57",
    lightAccent: "#C96442",
    secondary: "#F97316",
  },
  {
    key: "emeraldSage",
    name: "Emerald Sage",
    desc: "Research Green",
    darkAccent: "#2DD4BF",
    lightAccent: "#0D9488",
    secondary: "#34D399",
  },
];

const emptySubscribe = () => () => {};

export default function ThemeToggle({ className = "", compact = false }) {
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const mode = useThemeStore((state) => state.mode);
  const toggleMode = useThemeStore((state) => state.toggleMode);
  const preset = useThemeStore((state) => state.preset);
  const setPreset = useThemeStore((state) => state.setPreset);
  const initTheme = useThemeStore((state) => state.initTheme);

  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Initialize theme on mount safely
  useEffect(() => {
    initTheme();
  }, [initTheme]);

  // Click outside to close preset selector
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsPaletteOpen(false);
      }
    };
    if (isPaletteOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isPaletteOpen]);

  if (!mounted) {
    return (
      <div
        className={`flex items-center gap-1.5 shrink-0 opacity-0 pointer-events-none ${compact ? "w-[64px]" : "w-[72px]"} h-8`}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className={`relative flex items-center gap-1.5 ${className}`}
      ref={dropdownRef}
    >
      {/* Light / Dark Mode Toggle Button */}
      <button
        type="button"
        onClick={toggleMode}
        aria-label={`Switch to ${mode === "light" ? "dark" : "light"} theme`}
        className="p-2 rounded-lg border border-border-subtle bg-surface hover:bg-surface-elevated text-text-secondary hover:text-text-primary transition-transform duration-160 ease-out active:scale-[0.97] flex items-center justify-center cursor-pointer shadow-2xs shrink-0"
      >
        <div className="relative w-4 h-4 flex items-center justify-center">
          {/* Sun Icon */}
          <span
            className={`absolute transform transition-all duration-300 flex items-center justify-center ${
              mode === "light"
                ? "rotate-0 scale-100 opacity-100"
                : "rotate-90 scale-50 opacity-0 pointer-events-none"
            }`}
          >
            <Sun size={14} className="text-amber-500" />
          </span>

          {/* Moon Icon */}
          <span
            className={`absolute transform transition-all duration-300 flex items-center justify-center ${
              mode === "dark"
                ? "rotate-0 scale-100 opacity-100"
                : "-rotate-90 scale-50 opacity-0 pointer-events-none"
            }`}
          >
            <Moon size={14} className="text-indigo-400" />
          </span>
        </div>
      </button>

      {/* Preset Swatch Trigger Button */}
      <button
        type="button"
        onClick={() => setIsPaletteOpen((prev) => !prev)}
        aria-label="Select accent theme preset"
        className={`p-2 rounded-lg border transition-all duration-160 ease-out active:scale-[0.97] flex items-center justify-center cursor-pointer shadow-2xs shrink-0 ${
          isPaletteOpen
            ? "bg-accent-soft border-accent text-accent"
            : "border-border-subtle bg-surface hover:bg-surface-elevated text-text-secondary hover:text-text-primary"
        }`}
      >
        <Palette size={14} />
      </button>

      {/* Preset Dropdown Popover */}
      {isPaletteOpen && (
        <div
          className="absolute top-full right-0 mt-2 w-56 p-1.5 rounded-xl bg-surface z-50 shadow-xl border border-border-subtle animate-in fade-in-0 zoom-in-95 duration-150 origin-top-right"
          style={{ transformOrigin: "top right" }}
        >
          <div className="px-2.5 py-1.5 mb-1 border-b border-border-subtle">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted font-mono">
              Theme Presets
            </span>
          </div>

          <div className="space-y-1">
            {PRESET_OPTIONS.map((item) => {
              const isSelected = preset === item.key;
              const accentColor = mode === "dark" ? item.darkAccent : item.lightAccent;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setPreset(item.key);
                    setIsPaletteOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-colors cursor-pointer text-xs active:scale-[0.98] ${
                    isSelected
                      ? "bg-accent-soft text-text-primary font-semibold border border-accent/20"
                      : "hover:bg-surface-elevated text-text-secondary hover:text-text-primary border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {/* Swatch Pill */}
                    <div
                      className="w-4 h-4 rounded-full border border-white/20 shrink-0 shadow-xs"
                      style={{
                        background: `linear-gradient(135deg, ${accentColor}, ${item.secondary})`,
                      }}
                    />
                    <div>
                      <div className="font-medium text-xs leading-none">
                        {item.name}
                      </div>
                      <div className="text-[10px] text-text-muted mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                  </div>

                  {isSelected && (
                    <Check size={14} className="text-accent shrink-0 ml-2" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
