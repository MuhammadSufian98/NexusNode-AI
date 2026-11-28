import { create } from "zustand";

export const THEME_PRESETS = {
  glacierCobalt: {
    id: "glacierCobalt",
    name: "Glacier Cobalt",
    description: "High-trust precision and clean technical focus",
    dark: {
      canvas: "#07080B",
      surface: "#101218",
      surfaceElevated: "#171A23",
      glassBg: "rgba(18, 21, 30, 0.72)",
      glassBorder: "rgba(255, 255, 255, 0.10)",
      glassHighlight: "rgba(255, 255, 255, 0.08)",
      accent: "#3B82F6",
      accentSecondary: "#38BDF8",
      accentSoft: "rgba(59, 130, 246, 0.12)",
      accentFg: "#FFFFFF",
      textPrimary: "#F8FAFC",
      textSecondary: "#94A3B8",
      textMuted: "#64748B",
      borderSubtle: "rgba(255, 255, 255, 0.08)",
      success: "#10B981",
      userBubble: "#171A23",
      assistantBubble: "#101218",
      citationBg: "rgba(59, 130, 246, 0.12)",
      citationBorder: "rgba(59, 130, 246, 0.28)",
      citationAccent: "#38BDF8",
    },
    light: {
      canvas: "#E8ECF2",
      surface: "#FFFFFF",
      surfaceElevated: "#F3F5F9",
      glassBg: "rgba(255, 255, 255, 0.76)",
      glassBorder: "rgba(15, 23, 42, 0.08)",
      glassHighlight: "rgba(255, 255, 255, 0.90)",
      accent: "#2563EB",
      accentSecondary: "#0284C7",
      accentSoft: "rgba(37, 99, 235, 0.10)",
      accentFg: "#FFFFFF",
      textPrimary: "#0F172A",
      textSecondary: "#475569",
      textMuted: "#64748B",
      borderSubtle: "rgba(15, 23, 42, 0.08)",
      success: "#10B981",
      userBubble: "#F3F5F9",
      assistantBubble: "#FFFFFF",
      citationBg: "rgba(37, 99, 235, 0.08)",
      citationBorder: "rgba(37, 99, 235, 0.22)",
      citationAccent: "#2563EB",
    },
  },
  arcticEmerald: {
    id: "arcticEmerald",
    name: "Arctic Emerald",
    description: "Deep research, financial and scientific intelligence",
    dark: {
      canvas: "#07080B",
      surface: "#101218",
      surfaceElevated: "#171A23",
      glassBg: "rgba(18, 22, 28, 0.72)",
      glassBorder: "rgba(255, 255, 255, 0.10)",
      glassHighlight: "rgba(255, 255, 255, 0.08)",
      accent: "#14B8A6",
      accentSecondary: "#34D399",
      accentSoft: "rgba(20, 184, 166, 0.12)",
      accentFg: "#FFFFFF",
      textPrimary: "#F8FAFC",
      textSecondary: "#94A3B8",
      textMuted: "#64748B",
      borderSubtle: "rgba(255, 255, 255, 0.08)",
      success: "#10B981",
      userBubble: "#171A23",
      assistantBubble: "#101218",
      citationBg: "rgba(20, 184, 166, 0.12)",
      citationBorder: "rgba(20, 184, 166, 0.28)",
      citationAccent: "#34D399",
    },
    light: {
      canvas: "#E8ECF2",
      surface: "#FFFFFF",
      surfaceElevated: "#F3F5F9",
      glassBg: "rgba(255, 255, 255, 0.76)",
      glassBorder: "rgba(15, 23, 42, 0.08)",
      glassHighlight: "rgba(255, 255, 255, 0.90)",
      accent: "#0D9488",
      accentSecondary: "#059669",
      accentSoft: "rgba(13, 148, 136, 0.10)",
      accentFg: "#FFFFFF",
      textPrimary: "#0F172A",
      textSecondary: "#475569",
      textMuted: "#64748B",
      borderSubtle: "rgba(15, 23, 42, 0.08)",
      success: "#10B981",
      userBubble: "#F3F5F9",
      assistantBubble: "#FFFFFF",
      citationBg: "rgba(13, 148, 136, 0.08)",
      citationBorder: "rgba(13, 148, 136, 0.22)",
      citationAccent: "#0D9488",
    },
  },
  titaniumMono: {
    id: "titaniumMono",
    name: "Titanium Mono",
    description: "Apple Pro minimalist industrial architecture",
    dark: {
      canvas: "#07080B",
      surface: "#101218",
      surfaceElevated: "#171A23",
      glassBg: "rgba(18, 20, 24, 0.72)",
      glassBorder: "rgba(255, 255, 255, 0.10)",
      glassHighlight: "rgba(255, 255, 255, 0.08)",
      accent: "#E2E8F0",
      accentSecondary: "#38BDF8",
      accentSoft: "rgba(226, 232, 240, 0.12)",
      accentFg: "#0F172A",
      textPrimary: "#F8FAFC",
      textSecondary: "#94A3B8",
      textMuted: "#64748B",
      borderSubtle: "rgba(255, 255, 255, 0.08)",
      success: "#10B981",
      userBubble: "#171A23",
      assistantBubble: "#101218",
      citationBg: "rgba(226, 232, 240, 0.10)",
      citationBorder: "rgba(226, 232, 240, 0.25)",
      citationAccent: "#E2E8F0",
    },
    light: {
      canvas: "#E8ECF2",
      surface: "#FFFFFF",
      surfaceElevated: "#F3F5F9",
      glassBg: "rgba(255, 255, 255, 0.76)",
      glassBorder: "rgba(15, 23, 42, 0.08)",
      glassHighlight: "rgba(255, 255, 255, 0.90)",
      accent: "#0F172A",
      accentSecondary: "#0284C7",
      accentSoft: "rgba(15, 23, 42, 0.08)",
      accentFg: "#FFFFFF",
      textPrimary: "#0F172A",
      textSecondary: "#475569",
      textMuted: "#64748B",
      borderSubtle: "rgba(15, 23, 42, 0.08)",
      success: "#10B981",
      userBubble: "#F3F5F9",
      assistantBubble: "#FFFFFF",
      citationBg: "rgba(15, 23, 42, 0.06)",
      citationBorder: "rgba(15, 23, 42, 0.20)",
      citationAccent: "#0F172A",
    },
  },
};

// Backward-compatible alias for existing imports
export const PALETTES = THEME_PRESETS;

export function applyThemeToDom(presetKey, mode) {
  if (typeof document === "undefined") return;

  const validPresetKey = THEME_PRESETS[presetKey] ? presetKey : "glacierCobalt";
  const validMode = mode === "dark" ? "dark" : "light";
  const tokens = THEME_PRESETS[validPresetKey][validMode];
  const root = document.documentElement;

  // Toggle class for Tailwind dark selector
  if (validMode === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }

  // Inject primary theme tokens
  root.style.setProperty("--color-canvas", tokens.canvas);
  root.style.setProperty("--color-surface", tokens.surface);
  root.style.setProperty("--color-surface-elevated", tokens.surfaceElevated);
  root.style.setProperty("--glass-bg", tokens.glassBg);
  root.style.setProperty("--glass-border", tokens.glassBorder);
  root.style.setProperty("--glass-highlight", tokens.glassHighlight);

  // Liquid glass tokens
  const isDark = validMode === "dark";
  root.style.setProperty("--glass-rim", isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.72)");
  root.style.setProperty("--glass-edge-light", isDark ? "rgba(255, 255, 255, 0.26)" : "rgba(255, 255, 255, 0.96)");
  root.style.setProperty("--glass-edge-shade", isDark ? "rgba(0, 0, 0, 0.45)" : "rgba(15, 23, 42, 0.08)");
  root.style.setProperty("--glass-gloss", isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.52)");
  root.style.setProperty("--glass-frame", isDark ? "rgba(13, 16, 24, 0.42)" : "rgba(255, 255, 255, 0.42)");
  root.style.setProperty("--glass-rail", isDark ? "rgba(16, 20, 30, 0.48)" : "rgba(255, 255, 255, 0.52)");
  root.style.setProperty("--glass-card", isDark ? "rgba(20, 25, 38, 0.46)" : "rgba(255, 255, 255, 0.56)");
  root.style.setProperty("--glass-card-light", isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(255, 255, 255, 0.45)");
  root.style.setProperty("--glass-raised", isDark ? "rgba(32, 38, 54, 0.84)" : "rgba(255, 255, 255, 0.85)");

  root.style.setProperty("--color-accent", tokens.accent);
  root.style.setProperty("--color-accent-secondary", tokens.accentSecondary);
  root.style.setProperty("--color-accent-soft", tokens.accentSoft);
  root.style.setProperty("--color-accent-fg", tokens.accentFg);
  root.style.setProperty("--color-text-primary", tokens.textPrimary);
  root.style.setProperty("--color-text-secondary", tokens.textSecondary);
  root.style.setProperty("--color-text-muted", tokens.textMuted);
  root.style.setProperty("--color-border-subtle", tokens.borderSubtle);
  root.style.setProperty("--color-success", tokens.success);

  // Backward compatible variables
  root.style.setProperty("--canvas", tokens.canvas);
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

  // Legacy mappings for prior references
  root.style.setProperty("--accent-primary", tokens.accent);
  root.style.setProperty("--accent-hover", tokens.accentSecondary);
  root.style.setProperty("--bg-primary", tokens.canvas);
  root.style.setProperty("--bg-secondary", tokens.surfaceElevated);
  root.style.setProperty("--bg-surface", tokens.surface);
  root.style.setProperty("--border-primary", tokens.borderSubtle);
  root.style.setProperty("--color-main", tokens.accent);
  root.style.setProperty("--color-main-hover", tokens.accentSecondary);
}

export const useThemeStore = create((set, get) => ({
  mode: "dark",
  theme: "dark", // Backward-compatible alias
  preset: "glacierCobalt",
  activePaletteKey: "glacierCobalt",
  tokens: THEME_PRESETS.glacierCobalt.dark,

  initTheme: () => {
    if (typeof window === "undefined") return;

    const storedPreset = localStorage.getItem("nn_preset");
    const storedTheme = localStorage.getItem("nn_theme") || localStorage.getItem("nn_mode");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

    const initialMode = storedTheme || (prefersDark ? "dark" : "light");
    const initialPreset = storedPreset && THEME_PRESETS[storedPreset] ? storedPreset : "glacierCobalt";

    applyThemeToDom(initialPreset, initialMode);

    set({
      mode: initialMode,
      theme: initialMode,
      preset: initialPreset,
      activePaletteKey: initialPreset,
      tokens: THEME_PRESETS[initialPreset][initialMode],
    });
  },

  setMode: (newMode) => {
    if (typeof window === "undefined") return;
    const currentPreset = get().preset;
    localStorage.setItem("nn_theme", newMode);
    localStorage.setItem("nn_mode", newMode);

    applyThemeToDom(currentPreset, newMode);

    set({
      mode: newMode,
      theme: newMode,
      tokens: THEME_PRESETS[currentPreset][newMode],
    });
  },

  // Alias for backward compatibility
  setTheme: (newTheme) => {
    get().setMode(newTheme);
  },

  toggleMode: () => {
    const nextMode = get().mode === "dark" ? "light" : "dark";
    get().setMode(nextMode);
  },

  setPreset: (presetKey) => {
    if (!THEME_PRESETS[presetKey]) return;
    if (typeof window === "undefined") return;

    const currentMode = get().mode;
    localStorage.setItem("nn_preset", presetKey);

    applyThemeToDom(presetKey, currentMode);

    set({
      preset: presetKey,
      activePaletteKey: presetKey,
      tokens: THEME_PRESETS[presetKey][currentMode],
    });
  },

  // Backward compatible alias
  setPalette: (presetKey) => {
    get().setPreset(presetKey);
  },

  applyCssVariables: (tokens) => {
    const currentPreset = get().preset;
    const currentMode = get().mode;
    applyThemeToDom(currentPreset, currentMode);
  },
}));

export const useTheme = useThemeStore;
export default useThemeStore;
