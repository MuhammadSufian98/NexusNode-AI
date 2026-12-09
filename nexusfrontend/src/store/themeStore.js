import { create } from "zustand";

const LOCKED_LIGHT_TOKENS = {
  canvas: "#F9F9F8",
  sidebar: "#F2F2F0",
  surface: "#FFFFFF",
  surfaceElevated: "#F3F3F1",
  borderSubtle: "#E5E5E2",
  textPrimary: "#18181B",
  textSecondary: "#52525B",
  textMuted: "#8E8E93",
  accent: "#C96442",
  accentSecondary: "#B45309",
  accentSoft: "rgba(201, 100, 66, 0.12)",
  accentFg: "#FFFFFF",
  success: "#10B981",
  userBubble: "#F3F3F1",
  assistantBubble: "#FFFFFF",
  citationBg: "rgba(201, 100, 66, 0.08)",
  citationBorder: "rgba(201, 100, 66, 0.22)",
  citationAccent: "#C96442",
};

export const THEME_PRESETS = {
  claudeTerracotta: {
    id: "claudeTerracotta",
    name: "Claude Terracotta",
    description: "Warm editorial warmth inspired by Anthropic Claude",
    dot: "#C96442",
    light: LOCKED_LIGHT_TOKENS,
  },
};

export const PALETTES = THEME_PRESETS;

export function applyThemeToDom() {
  if (typeof document === "undefined") return;

  const tokens = LOCKED_LIGHT_TOKENS;
  const root = document.documentElement;

  root.classList.remove("dark");
  root.style.colorScheme = "light";

  root.style.setProperty("--color-canvas", tokens.canvas);
  root.style.setProperty("--color-sidebar", tokens.sidebar);
  root.style.setProperty("--color-surface", tokens.surface);
  root.style.setProperty("--color-surface-elevated", tokens.surfaceElevated);
  root.style.setProperty("--color-border-subtle", tokens.borderSubtle);
  root.style.setProperty("--color-text-primary", tokens.textPrimary);
  root.style.setProperty("--color-text-secondary", tokens.textSecondary);
  root.style.setProperty("--color-text-muted", tokens.textMuted);

  root.style.setProperty("--color-accent", tokens.accent);
  root.style.setProperty("--color-accent-secondary", tokens.accentSecondary);
  root.style.setProperty("--color-accent-soft", tokens.accentSoft);
  root.style.setProperty("--color-accent-fg", tokens.accentFg);
  root.style.setProperty("--color-success", tokens.success);

  root.style.setProperty("--canvas", tokens.canvas);
  root.style.setProperty("--sidebar", tokens.sidebar);
  root.style.setProperty("--surface", tokens.surface);
  root.style.setProperty("--surface-elevated", tokens.surfaceElevated);
  root.style.setProperty("--border-subtle", tokens.borderSubtle);
  root.style.setProperty("--text-primary", tokens.textPrimary);
  root.style.setProperty("--text-secondary", tokens.textSecondary);
  root.style.setProperty("--text-muted", tokens.textMuted);
  root.style.setProperty("--user-bubble", tokens.userBubble);
  root.style.setProperty("--assistant-bubble", tokens.assistantBubble);
  root.style.setProperty("--citation-bg", tokens.citationBg);
  root.style.setProperty("--citation-border", tokens.citationBorder);
  root.style.setProperty("--citation-accent", tokens.citationAccent);

  root.style.setProperty("--glass-bg", tokens.surface);
  root.style.setProperty("--glass-border", tokens.borderSubtle);
  root.style.setProperty("--glass-highlight", "transparent");
  root.style.setProperty("--glass-rim", tokens.borderSubtle);
  root.style.setProperty("--glass-edge-light", "transparent");
  root.style.setProperty("--glass-edge-shade", "transparent");
  root.style.setProperty("--glass-gloss", "transparent");
  root.style.setProperty("--glass-frame", tokens.surface);
  root.style.setProperty("--glass-rail", tokens.sidebar);
  root.style.setProperty("--glass-card", tokens.surface);
  root.style.setProperty("--glass-card-light", "transparent");
  root.style.setProperty("--glass-raised", tokens.surfaceElevated);

  root.style.setProperty("--bg-primary", tokens.canvas);
  root.style.setProperty("--bg-secondary", tokens.surfaceElevated);
  root.style.setProperty("--bg-surface", tokens.surface);
  root.style.setProperty("--border-primary", tokens.borderSubtle);
}

export const useThemeStore = create(() => ({
  mode: "light",
  theme: "light",
  preset: "claudeTerracotta",
  activePaletteKey: "claudeTerracotta",
  tokens: LOCKED_LIGHT_TOKENS,

  initTheme: () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("nn_theme");
        localStorage.removeItem("nn_mode");
        localStorage.removeItem("nn_preset");
      } catch {
        // ignore
      }
    }
    applyThemeToDom();
  },

  setMode: () => applyThemeToDom(),
  setTheme: () => applyThemeToDom(),
  toggleMode: () => applyThemeToDom(),
  setPreset: () => applyThemeToDom(),
  setPalette: () => applyThemeToDom(),
  applyCssVariables: () => applyThemeToDom(),
}));

export const useTheme = useThemeStore;
export default useThemeStore;
