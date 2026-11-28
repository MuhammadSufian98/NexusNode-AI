import { create } from "zustand";

export const THEME_PRESETS = {
  slateIndigo: {
    id: "slateIndigo",
    name: "Slate Indigo",
    description: "Claude & Gemini precision blue with daylight neutrality",
    dot: "#2563EB",
    darkDot: "#60A5FA",
    dark: {
      canvas: "#131314",
      sidebar: "#1A1A1C",
      surface: "#1E1F22",
      surfaceElevated: "#28292D",
      borderSubtle: "#2E3035",
      textPrimary: "#F4F4F5",
      textSecondary: "#A1A1AA",
      textMuted: "#71717A",
      accent: "#60A5FA",
      accentSecondary: "#93C5FD",
      accentSoft: "rgba(96, 165, 250, 0.12)",
      accentFg: "#0F172A",
      success: "#10B981",
      userBubble: "#28292D",
      assistantBubble: "#1E1F22",
      citationBg: "rgba(96, 165, 250, 0.12)",
      citationBorder: "rgba(96, 165, 250, 0.28)",
      citationAccent: "#60A5FA",
    },
    light: {
      canvas: "#F9F9F8",
      sidebar: "#F2F2F0",
      surface: "#FFFFFF",
      surfaceElevated: "#F3F3F1",
      borderSubtle: "#E5E5E2",
      textPrimary: "#18181B",
      textSecondary: "#52525B",
      textMuted: "#8E8E93",
      accent: "#2563EB",
      accentSecondary: "#1D4ED8",
      accentSoft: "rgba(37, 99, 235, 0.10)",
      accentFg: "#FFFFFF",
      success: "#10B981",
      userBubble: "#F3F3F1",
      assistantBubble: "#FFFFFF",
      citationBg: "rgba(37, 99, 235, 0.08)",
      citationBorder: "rgba(37, 99, 235, 0.22)",
      citationAccent: "#2563EB",
    },
  },
  claudeTerracotta: {
    id: "claudeTerracotta",
    name: "Claude Terracotta",
    description: "Warm editorial warmth inspired by Anthropic Claude",
    dot: "#C96442",
    darkDot: "#E07A57",
    dark: {
      canvas: "#131314",
      sidebar: "#1A1A1C",
      surface: "#1E1F22",
      surfaceElevated: "#28292D",
      borderSubtle: "#2E3035",
      textPrimary: "#F4F4F5",
      textSecondary: "#A1A1AA",
      textMuted: "#71717A",
      accent: "#E07A57",
      accentSecondary: "#F97316",
      accentSoft: "rgba(224, 122, 87, 0.14)",
      accentFg: "#FFFFFF",
      success: "#10B981",
      userBubble: "#28292D",
      assistantBubble: "#1E1F22",
      citationBg: "rgba(224, 122, 87, 0.12)",
      citationBorder: "rgba(224, 122, 87, 0.28)",
      citationAccent: "#E07A57",
    },
    light: {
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
      accentSoft: "rgba(201, 100, 66, 0.10)",
      accentFg: "#FFFFFF",
      success: "#10B981",
      userBubble: "#F3F3F1",
      assistantBubble: "#FFFFFF",
      citationBg: "rgba(201, 100, 66, 0.08)",
      citationBorder: "rgba(201, 100, 66, 0.22)",
      citationAccent: "#C96442",
    },
  },
  emeraldSage: {
    id: "emeraldSage",
    name: "Emerald Sage",
    description: "Scientific and academic deep research intelligence",
    dot: "#0D9488",
    darkDot: "#2DD4BF",
    dark: {
      canvas: "#131314",
      sidebar: "#1A1A1C",
      surface: "#1E1F22",
      surfaceElevated: "#28292D",
      borderSubtle: "#2E3035",
      textPrimary: "#F4F4F5",
      textSecondary: "#A1A1AA",
      textMuted: "#71717A",
      accent: "#2DD4BF",
      accentSecondary: "#5EEAD4",
      accentSoft: "rgba(45, 212, 191, 0.12)",
      accentFg: "#0F172A",
      success: "#10B981",
      userBubble: "#28292D",
      assistantBubble: "#1E1F22",
      citationBg: "rgba(45, 212, 191, 0.12)",
      citationBorder: "rgba(45, 212, 191, 0.28)",
      citationAccent: "#2DD4BF",
    },
    light: {
      canvas: "#F9F9F8",
      sidebar: "#F2F2F0",
      surface: "#FFFFFF",
      surfaceElevated: "#F3F3F1",
      borderSubtle: "#E5E5E2",
      textPrimary: "#18181B",
      textSecondary: "#52525B",
      textMuted: "#8E8E93",
      accent: "#0D9488",
      accentSecondary: "#0F766E",
      accentSoft: "rgba(13, 148, 136, 0.10)",
      accentFg: "#FFFFFF",
      success: "#10B981",
      userBubble: "#F3F3F1",
      assistantBubble: "#FFFFFF",
      citationBg: "rgba(13, 148, 136, 0.08)",
      citationBorder: "rgba(13, 148, 136, 0.22)",
      citationAccent: "#0D9488",
    },
  },
};

// Aliases for backward compatibility with previous preset keys
THEME_PRESETS.glacierCobalt = THEME_PRESETS.slateIndigo;
THEME_PRESETS.titaniumMono = THEME_PRESETS.claudeTerracotta;
THEME_PRESETS.arcticEmerald = THEME_PRESETS.emeraldSage;

export const PALETTES = THEME_PRESETS;

export function applyThemeToDom(presetKey, mode) {
  if (typeof document === "undefined") return;

  const resolvedKey =
    presetKey === "glacierCobalt"
      ? "slateIndigo"
      : presetKey === "titaniumMono"
      ? "claudeTerracotta"
      : presetKey === "arcticEmerald"
      ? "emeraldSage"
      : THEME_PRESETS[presetKey]
      ? presetKey
      : "slateIndigo";

  const validMode = mode === "dark" ? "dark" : "light";
  const tokens = THEME_PRESETS[resolvedKey][validMode];
  const root = document.documentElement;

  // Toggle class for Tailwind dark selector
  if (validMode === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }

  // Inject primary flat tonal tokens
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

  // Backward-compatible variable aliases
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

  // Clean flat glass fallbacks (replacing heavy blur with solid surfaces)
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

export const useThemeStore = create((set, get) => ({
  mode: "dark",
  theme: "dark",
  preset: "slateIndigo",
  activePaletteKey: "slateIndigo",
  tokens: THEME_PRESETS.slateIndigo.dark,

  initTheme: () => {
    if (typeof window === "undefined") return;

    let storedPreset = localStorage.getItem("nn_preset");
    if (storedPreset === "glacierCobalt") storedPreset = "slateIndigo";
    if (storedPreset === "titaniumMono") storedPreset = "claudeTerracotta";
    if (storedPreset === "arcticEmerald") storedPreset = "emeraldSage";

    const storedTheme = localStorage.getItem("nn_theme") || localStorage.getItem("nn_mode");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

    const initialMode = storedTheme || (prefersDark ? "dark" : "light");
    const initialPreset = storedPreset && THEME_PRESETS[storedPreset] ? storedPreset : "slateIndigo";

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

  setTheme: (newTheme) => {
    get().setMode(newTheme);
  },

  toggleMode: () => {
    const nextMode = get().mode === "dark" ? "light" : "dark";
    get().setMode(nextMode);
  },

  setPreset: (presetKey) => {
    const resolved =
      presetKey === "glacierCobalt"
        ? "slateIndigo"
        : presetKey === "titaniumMono"
        ? "claudeTerracotta"
        : presetKey === "arcticEmerald"
        ? "emeraldSage"
        : presetKey;

    if (!THEME_PRESETS[resolved]) return;
    if (typeof window === "undefined") return;

    const currentMode = get().mode;
    localStorage.setItem("nn_preset", resolved);

    applyThemeToDom(resolved, currentMode);

    set({
      preset: resolved,
      activePaletteKey: resolved,
      tokens: THEME_PRESETS[resolved][currentMode],
    });
  },

  setPalette: (presetKey) => {
    get().setPreset(presetKey);
  },

  applyCssVariables: () => {
    const currentPreset = get().preset;
    const currentMode = get().mode;
    applyThemeToDom(currentPreset, currentMode);
  },
}));

export const useTheme = useThemeStore;
export default useThemeStore;
