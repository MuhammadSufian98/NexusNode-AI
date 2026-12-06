"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";

export const COMPANION_AURAS = {
  "gel-indigo": {
    id: "gel-indigo",
    label: "Gel Indigo (Default)",
    color: "#5B5CE6",
    emissive: "#4F46E5",
    crown: "#F3E8FF",
    underBounce: "#38BDF8",
    rim1: "#38BDF8",
    rim2: "#F3E8FF",
    shadowColor: "rgba(91, 92, 230, 0.55)",
  },
  terracotta: {
    id: "terracotta",
    label: "Terracotta",
    color: "#D95D39",
    emissive: "#F59E0B",
    crown: "#FFF7ED",
    underBounce: "#F59E0B",
    rim1: "#22D3EE",
    rim2: "#A78BFA",
    shadowColor: "rgba(217, 93, 57, 0.52)",
  },
  cyan: {
    id: "cyan",
    label: "Iridescent Cyan",
    color: "#06B6D4",
    emissive: "#38BDF8",
    crown: "#ECFEFF",
    underBounce: "#818CF8",
    rim1: "#F472B6",
    rim2: "#38BDF8",
    shadowColor: "rgba(6, 182, 212, 0.52)",
  },
  auto: {
    id: "auto",
    label: "Auto Mood",
    color: "#5B5CE6",
    emissive: "#4F46E5",
    crown: "#F3E8FF",
    underBounce: "#38BDF8",
    rim1: "#38BDF8",
    rim2: "#F3E8FF",
    shadowColor: "rgba(91, 92, 230, 0.55)",
  },
};

// Backward-compatible alias
export const COMPANION_PRESETS = COMPANION_AURAS;

export const COMPANION_PERSONALITIES = [
  { id: "playful", label: "Playful" },
  { id: "scholar", label: "Scholar" },
  { id: "aggressive", label: "Aggressive" },
  { id: "zen", label: "Zen" },
];

// Backward-compatible alias
export const PERSONALITIES = COMPANION_PERSONALITIES;

const DEFAULT_STORAGE_KEY = "nexus_companion_prefs_v1";

const CompanionContext = createContext(null);

export function CompanionProvider({
  children,
  defaultName = "Nexo",
  defaultAura = "gel-indigo",
  defaultPersonality = "playful",
  storageKey = DEFAULT_STORAGE_KEY,
  dialogueOverrides = null,
  onStartTour = null,
}) {
  const initialConfig = useMemo(
    () => ({
      personality: defaultPersonality,
      skin: defaultAura === "indigo" ? "gel-indigo" : defaultAura,
      idleThoughtsEnabled: true,
      hoverReactionsEnabled: true,
      isSleeping: false,
      enabled: true,
    }),
    [defaultAura, defaultPersonality]
  );

  const [config, setConfig] = useState(initialConfig);
  const configRef = useRef(initialConfig);
  const [spotlightTarget, setSpotlightTarget] = useState(null);
  const [tourBubble, setTourBubble] = useState(null);

  const useIsoLayoutEffect =
    typeof window !== "undefined" ? useLayoutEffect : useEffect;

  // Hydrate persisted preferences synchronously on client mount
  useIsoLayoutEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.aura && !parsed.skin) parsed.skin = parsed.aura;
        if (parsed.skin === "indigo") parsed.skin = "gel-indigo";
        setConfig((prev) => {
          const next = { ...prev, ...parsed };
          configRef.current = next;
          return next;
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  const updateConfig = useCallback(
    (patch) => {
      const prev = configRef.current;
      const next = { ...prev, ...patch };
      if (next.skin) {
        next.aura = next.skin;
      }
      const changed = Object.keys(next).some((k) => prev[k] !== next[k]);
      if (!changed) return;
      configRef.current = next;
      setConfig(next);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    },
    [storageKey]
  );

  const react = useCallback((detail = {}) => {
    if (typeof window === "undefined") return;
    if ("spotlightTarget" in detail) {
      setSpotlightTarget(detail.spotlightTarget || null);
    }
    window.dispatchEvent(new CustomEvent("companion:react", { detail }));
  }, [setSpotlightTarget]);

  const nudge = useCallback(
    ({ targetSelector, spotlightTarget: spot = null, text, mood = "curious", durationMs = 4800 } = {}) => {
      react({ targetSelector, spotlightTarget: spot, text, mood, durationMs });
    },
    [react]
  );

  const clearSpotlight = useCallback(() => {
    setSpotlightTarget((prev) => (prev === null ? prev : null));
  }, [setSpotlightTarget]);

  const clearTourBubble = useCallback(() => {
    setTourBubble((prev) => (prev === null ? prev : null));
  }, [setTourBubble]);

  const triggerDizzyAngrySequence = useCallback(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("companion:shake"));
  }, []);

  const setAura = useCallback(
    (aura) => updateConfig({ skin: aura === "indigo" ? "gel-indigo" : aura }),
    [updateConfig]
  );

  const setPersonality = useCallback(
    (personality) => updateConfig({ personality }),
    [updateConfig]
  );

  const toggleIdleThoughts = useCallback(
    () =>
      updateConfig({
        idleThoughtsEnabled: !configRef.current.idleThoughtsEnabled,
      }),
    [updateConfig]
  );

  const toggleHoverReactions = useCallback(
    () =>
      updateConfig({
        hoverReactionsEnabled: !configRef.current.hoverReactionsEnabled,
      }),
    [updateConfig]
  );

  const setIsSleeping = useCallback(
    (isSleeping) => updateConfig({ isSleeping: Boolean(isSleeping) }),
    [updateConfig]
  );

  const setEnabled = useCallback(
    (enabled) => updateConfig({ enabled: Boolean(enabled) }),
    [updateConfig]
  );

  const isTourLocked = Boolean(spotlightTarget?.active || tourBubble);

  const value = useMemo(
    () => ({
      name: defaultName,
      config,
      dialogueOverrides,
      onStartTour,
      spotlightTarget,
      setSpotlightTarget,
      clearSpotlight,
      tourBubble,
      setTourBubble,
      clearTourBubble,
      isTourLocked,
      setPersonality,
      setSkin: setAura,
      setAura,
      toggleIdleThoughts,
      toggleHoverReactions,
      setIsSleeping,
      setEnabled,
      react,
      nudge,
      triggerDizzyAngrySequence,
      triggerShakeSequence: triggerDizzyAngrySequence,
    }),
    [
      defaultName,
      config,
      dialogueOverrides,
      onStartTour,
      spotlightTarget,
      setSpotlightTarget,
      clearSpotlight,
      tourBubble,
      setTourBubble,
      clearTourBubble,
      isTourLocked,
      setPersonality,
      setAura,
      toggleIdleThoughts,
      toggleHoverReactions,
      setIsSleeping,
      setEnabled,
      react,
      nudge,
      triggerDizzyAngrySequence,
    ]
  );

  return (
    <CompanionContext.Provider value={value}>
      {children}
    </CompanionContext.Provider>
  );
}

export function useCompanion() {
  const ctx = useContext(CompanionContext);
  if (ctx) return ctx;
  // Safe standalone fallback if used without CompanionProvider
  const fallbackReact = (detail = {}) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("companion:react", { detail }));
    }
  };
  const fallbackShake = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("companion:shake"));
    }
  };
  return {
    name: "Nexo",
    config: {
      personality: "playful",
      skin: "gel-indigo",
      idleThoughtsEnabled: true,
      hoverReactionsEnabled: true,
      isSleeping: false,
    },
    dialogueOverrides: null,
    onStartTour: null,
    spotlightTarget: null,
    setSpotlightTarget: () => {},
    clearSpotlight: () => {},
    tourBubble: null,
    setTourBubble: () => {},
    clearTourBubble: () => {},
    isTourLocked: false,
    setPersonality: () => {},
    setSkin: () => {},
    setAura: () => {},
    toggleIdleThoughts: () => {},
    toggleHoverReactions: () => {},
    setIsSleeping: () => {},
    react: fallbackReact,
    nudge: ({ targetSelector, text, mood = "curious", durationMs = 4800 } = {}) =>
      fallbackReact({ targetSelector, text, mood, durationMs }),
    triggerDizzyAngrySequence: fallbackShake,
    triggerShakeSequence: fallbackShake,
  };
}
