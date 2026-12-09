"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useVelocity,
  animate,
} from "framer-motion";
import {
  Sparkles,
  Compass,
  Moon,
  X,
  MessageCircle,
  MousePointerClick,
  Zap,
} from "lucide-react";
import {
  useCompanion,
  COMPANION_AURAS,
  COMPANION_PERSONALITIES,
} from "./CompanionContext";
import { pickDialogueLine } from "./companionDialogue";

const SoftBodyBlobRig = dynamic(() => import("./SoftBodyBlobRig"), {
  ssr: false,
});

const DEFAULT_BOUNDARY_PADDING = {
  top: 72,
  bottom: 96,
  left: 20,
  right: 20,
};

function getSafeBounds(winW, winH, size, padding) {
  const minX = padding.left;
  const maxX = Math.max(minX, winW - size - padding.right);
  const minY = padding.top;
  const maxY = Math.max(minY, winH - size - padding.bottom);
  return { minX, maxX, minY, maxY };
}

function getResponsiveOrbSize(winW) {
  if (winW < 640) return 74;
  if (winW <= 1360) return 86;
  return 104;
}

export default function BlobCompanion({
  size: sizeOverride = null,
  boundaryPadding = DEFAULT_BOUNDARY_PADDING,
  initialCorner = "bottom-right",
  enableHoverSensor = true,
  enableIdleThoughts = true,
  spotlightTarget = null,
}) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const [responsiveSize, setResponsiveSize] = useState(() =>
    typeof window !== "undefined" ? getResponsiveOrbSize(window.innerWidth) : 86
  );
  const size = sizeOverride ?? responsiveSize;

  const {
    name,
    config,
    dialogueOverrides,
    onStartTour,
    spotlightTarget: ctxSpotlightTarget,
    tourBubble,
    isTourLocked: ctxIsTourLocked,
    setPersonality,
    setSkin,
    toggleIdleThoughts,
    toggleHoverReactions,
    setIsSleeping,
  } = useCompanion();

  const mergedPadding = {
    ...DEFAULT_BOUNDARY_PADDING,
    ...(boundaryPadding || {}),
  };

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [statusMood, setStatusMood] = useState("idle");
  const [bubble, setBubble] = useState(null); // { text, isThought }
  const [popoverPlacement, setPopoverPlacement] = useState({
    alignRight: true,
    placeBelow: false,
  });
  const [popoverCoords, setPopoverCoords] = useState({
    left: undefined,
    right: 20,
    top: undefined,
    bottom: 140,
  });
  const [bounds, setBounds] = useState({ minX: 20, maxX: 900, minY: 72, maxY: 600 });
  const [beamGeom, setBeamGeom] = useState(null);

  const orbRef = useRef(null);
  const popoverRef = useRef(null);

  const x = useMotionValue(840);
  const y = useMotionValue(520);
  const vx = useVelocity(x);
  const vy = useVelocity(y);

  // Refs mutated at 60fps with zero React re-renders
  const moodRef = useRef("idle");
  const velocityRef = useRef({ vx: 0, vy: 0, speed: 0 });
  const wallSquishRef = useRef({ left: 0, right: 0, top: 0, bottom: 0 });
  const hoverDirRef = useRef({ x: 0, y: 0, active: false });
  const cursorRef = useRef({ x: 0, y: 0 });
  const spotlightDirRef = useRef({ x: 0, y: 0, active: false });
  const shadowRef = useRef(null);
  const pointerDownPosRef = useRef({ x: 0, y: 0 });
  const personalityRef = useRef(config.personality);
  const skinRef = useRef(config.skin);
  const overridesRef = useRef(dialogueOverrides);

  useEffect(() => {
    overridesRef.current = dialogueOverrides;
  }, [dialogueOverrides]);

  const isDraggingRef = useRef(false);
  const isShakeSequenceRef = useRef(false);
  const dragDistanceRef = useRef(0);
  const peakSpeedRef = useRef(0);
  const flipTimestampsRef = useRef([]);
  const lastDirRef = useRef({ vx: 0, vy: 0 });
  const lastHoverBubbleAtRef = useRef(0);
  const lastPhysicsBubbleAtRef = useRef(0);
  const pokeCountRef = useRef(0);

  const dizzyTimeoutRef = useRef(null);
  const angryTimeoutRef = useRef(null);
  const moodTimeoutRef = useRef(null);
  const bubbleTimeoutRef = useRef(null);
  const hoverDwellTimeoutRef = useRef(null);
  const lastHoverElRef = useRef(null);

  useEffect(() => {
    personalityRef.current = config.personality;
  }, [config.personality]);

  useEffect(() => {
    skinRef.current = config.skin;
  }, [config.skin]);

  const clampToBounds = useCallback((nx, ny, b) => {
    return {
      cx: Math.min(b.maxX, Math.max(b.minX, nx)),
      cy: Math.min(b.maxY, Math.max(b.minY, ny)),
    };
  }, []);

  const computePlacement = useCallback(() => {
    const curX = x.get();
    const curY = y.get();
    const winW = typeof window !== "undefined" ? window.innerWidth : 1024;
    const winH = typeof window !== "undefined" ? window.innerHeight : 768;
    const alignRight = curX + size / 2 > winW * 0.5;
    const placeBelow = curY < 320;

    setPopoverCoords({
      left: alignRight ? undefined : Math.max(12, curX),
      right: alignRight ? Math.max(12, winW - (curX + size)) : undefined,
      top: placeBelow ? curY + size + 8 : undefined,
      bottom: placeBelow ? undefined : Math.max(12, winH - curY + 8),
    });

    return { alignRight, placeBelow };
  }, [size, x, y]);

  // Outside-click dismissal when popover is open
  useEffect(() => {
    if (!isMenuOpen) return;
    const handleOutsidePointerDown = (e) => {
      if (
        !popoverRef.current?.contains(e.target) &&
        !orbRef.current?.contains(e.target)
      ) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () =>
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [isMenuOpen]);

  const showBubble = useCallback(
    (text, { isThought = false, durationMs = 5000 } = {}) => {
      if (!text) return;
      setPopoverPlacement(computePlacement());
      setBubble({ text, isThought });
      clearTimeout(bubbleTimeoutRef.current);
      bubbleTimeoutRef.current = setTimeout(() => {
        setBubble(null);
      }, durationMs);
    },
    [computePlacement]
  );

  const activeSpotlight = spotlightTarget || ctxSpotlightTarget;
  const isTourLocked = Boolean(ctxIsTourLocked || activeSpotlight?.active || tourBubble);

  useEffect(() => {
    if (isTourLocked) {
      setIsMenuOpen(false);
    }
  }, [isTourLocked]);

  // Update Spotlight Beam Rig geometry & eye aim direction
  useEffect(() => {
    if (!mounted || config.isSleeping || !activeSpotlight?.active) {
      spotlightDirRef.current = { x: 0, y: 0, active: false };
      setBeamGeom(null);
      return;
    }

    const updateBeam = () => {
      const originX = x.get() + size / 2;
      const originY = y.get() + size * 0.48;
      const targetCx = activeSpotlight.x + (activeSpotlight.width || 0) / 2;
      const targetCy = activeSpotlight.y + (activeSpotlight.height || 0) / 2;
      const dx = targetCx - originX;
      const dy = targetCy - originY;
      const dist = Math.hypot(dx, dy) || 1;

      spotlightDirRef.current = {
        x: Math.max(-1, Math.min(1, dx / Math.max(180, dist))),
        y: Math.max(-1, Math.min(1, -dy / Math.max(180, dist))),
        active: true,
      };

      const angle = Math.atan2(dy, dx);
      const halfSpread = Math.min(0.28, Math.max(0.1, (activeSpotlight.height || 64) / (2 * dist)));
      const perpX = -Math.sin(angle);
      const perpY = Math.cos(angle);
      const spreadRadius = Math.max(28, Math.min(96, Math.tan(halfSpread) * dist));

      setBeamGeom({
        ox: originX,
        oy: originY,
        p1x: targetCx + perpX * spreadRadius,
        p1y: targetCy + perpY * spreadRadius,
        p2x: targetCx - perpX * spreadRadius,
        p2y: targetCy - perpY * spreadRadius,
      });
    };

    updateBeam();
    const unsubX = x.on("change", updateBeam);
    const unsubY = y.on("change", updateBeam);
    return () => {
      unsubX();
      unsubY();
    };
  }, [mounted, config.isSleeping, activeSpotlight, size, x, y]);

  const triggerShakeSequence = useCallback(() => {
    clearTimeout(dizzyTimeoutRef.current);
    clearTimeout(angryTimeoutRef.current);
    clearTimeout(moodTimeoutRef.current);

    isShakeSequenceRef.current = true;
    moodRef.current = "dizzy";
    showBubble(
      pickDialogueLine("physicsReactions", {
        personality: personalityRef.current,
        subKey: "dizzy",
        overrides: overridesRef.current,
      }),
      { durationMs: 2900 }
    );

    dizzyTimeoutRef.current = setTimeout(() => {
      moodRef.current = "angry";
      showBubble(
        pickDialogueLine("physicsReactions", {
          personality: personalityRef.current,
          subKey: "angry",
          overrides: overridesRef.current,
        }),
        { durationMs: 2800 }
      );

      angryTimeoutRef.current = setTimeout(() => {
        isShakeSequenceRef.current = false;
        if (!isDraggingRef.current) {
          moodRef.current = "idle";
        }
      }, 2800);
    }, 3000);
  }, [showBubble]);

  // Cleanup shake timers on unmount
  useEffect(() => {
    return () => {
      clearTimeout(dizzyTimeoutRef.current);
      clearTimeout(angryTimeoutRef.current);
      clearTimeout(moodTimeoutRef.current);
      clearTimeout(bubbleTimeoutRef.current);
    };
  }, []);

  // Continuous window-wide mouse tracking (or locked gaze onto spotlightTarget during tutorial)
  useEffect(() => {
    if (!mounted || config.isSleeping) return;

    if (isTourLocked && activeSpotlight?.active) {
      let rafId = null;
      const syncLockedGaze = () => {
        const rect = orbRef.current?.getBoundingClientRect();
        if (rect && rect.width >= 10) {
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const targetCx = activeSpotlight.x + (activeSpotlight.width || 0) / 2;
          const targetCy = activeSpotlight.y + (activeSpotlight.height || 0) / 2;
          const dx = targetCx - cx;
          const dy = targetCy - cy;
          const dist = Math.hypot(dx, dy) || 1;
          const normX = Math.max(-1, Math.min(1, dx / Math.max(140, dist)));
          const normY = Math.max(-1, Math.min(1, -dy / Math.max(140, dist)));
          cursorRef.current = { x: normX, y: normY };
          spotlightDirRef.current = { x: normX, y: normY, active: true };
        }
        rafId = requestAnimationFrame(syncLockedGaze);
      };
      rafId = requestAnimationFrame(syncLockedGaze);
      return () => cancelAnimationFrame(rafId);
    }

    const handleCursorMove = (e) => {
      if (isTourLocked) return;
      const rect = orbRef.current?.getBoundingClientRect();
      if (!rect || rect.width < 10) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const rawX = (e.clientX - cx) / 260;
      const rawY = -(e.clientY - cy) / 260;
      if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return;
      cursorRef.current = {
        x: Math.max(-1, Math.min(1, rawX)),
        y: Math.max(-1, Math.min(1, rawY)),
      };
    };
    window.addEventListener("pointermove", handleCursorMove, { passive: true });
    return () => window.removeEventListener("pointermove", handleCursorMove);
  }, [mounted, config.isSleeping, isTourLocked, activeSpotlight]);

  // Measure viewport, adapt responsive orb size, & enforce safe-zone on resize
  useEffect(() => {
    if (!mounted) return;
    const updateBounds = (isInitial = false) => {
      const nextSize =
        sizeOverride ?? getResponsiveOrbSize(window.innerWidth);
      if (sizeOverride == null) {
        setResponsiveSize(nextSize);
      }
      const b = getSafeBounds(window.innerWidth, window.innerHeight, nextSize, mergedPadding);
      setBounds(b);
      if (isInitial) {
        x.set(initialCorner === "bottom-left" ? b.minX : b.maxX);
        y.set(b.maxY);
      } else {
        const { cx, cy } = clampToBounds(x.get(), y.get(), b);
        x.set(cx);
        y.set(cy);
      }
    };
    const raf = requestAnimationFrame(() => updateBounds(true));
    const onResize = () => updateBounds(false);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [
    mounted,
    sizeOverride,
    initialCorner,
    mergedPadding.top,
    mergedPadding.right,
    mergedPadding.bottom,
    mergedPadding.left,
    x,
    y,
    clampToBounds,
  ]);

  // Real-time velocity, soft-body wall squish, & shake detection
  useEffect(() => {
    if (!mounted || config.isSleeping) return;

    const updatePhysics = () => {
      const curVx = vx.get();
      const curVy = vy.get();
      const speed = Math.hypot(curVx, curVy);
      velocityRef.current = { vx: curVx, vy: curVy, speed };

      if (isDraggingRef.current) {
        peakSpeedRef.current = Math.max(peakSpeedRef.current, speed);

        // Rapid shake detector: speed > 750 px/s with >= 2 rapid direction flips within 600ms
        if (!isShakeSequenceRef.current && speed > 750) {
          const now = Date.now();
          const prev = lastDirRef.current;
          if (prev.vx !== 0 || prev.vy !== 0) {
            const dot = curVx * prev.vx + curVy * prev.vy;
            if (dot < 0) {
              flipTimestampsRef.current = [
                ...flipTimestampsRef.current.filter((ts) => now - ts <= 600),
                now,
              ];
              lastDirRef.current = { vx: curVx, vy: curVy };
              if (flipTimestampsRef.current.length >= 2) {
                flipTimestampsRef.current = [];
                triggerShakeSequence();
              }
            }
          } else {
            lastDirRef.current = { vx: curVx, vy: curVy };
          }
        }

        const curX = x.get();
        const curY = y.get();
        const leftSquish = Math.max(0, Math.min(1, (bounds.minX + 12 - curX) / 14));
        const rightSquish = Math.max(0, Math.min(1, (curX - (bounds.maxX - 12)) / 14));
        const topSquish = Math.max(0, Math.min(1, (bounds.minY + 12 - curY) / 14));
        const bottomSquish = Math.max(0, Math.min(1, (curY - (bounds.maxY - 12)) / 14));

        wallSquishRef.current = {
          left: leftSquish,
          right: rightSquish,
          top: topSquish,
          bottom: bottomSquish,
        };

        if (isShakeSequenceRef.current) return;

        const isHorizSquish = leftSquish > 0.15 || rightSquish > 0.15;
        const isVertSquish = topSquish > 0.15 || bottomSquish > 0.15;
        const isCorner = isHorizSquish && isVertSquish;

        if (isHorizSquish || isVertSquish) {
          moodRef.current = "squished";
          const now = Date.now();
          if (now - lastPhysicsBubbleAtRef.current > 4500) {
            lastPhysicsBubbleAtRef.current = now;
            showBubble(
              pickDialogueLine("physicsReactions", {
                personality: personalityRef.current,
                subKey: isCorner ? "corner" : "squish",
                overrides: overridesRef.current,
              }),
              { durationMs: 3200 }
            );
          }
        } else if (speed >= 380) {
          moodRef.current = "zooming";
          const now = Date.now();
          if (speed >= 700 && now - lastPhysicsBubbleAtRef.current > 5000) {
            lastPhysicsBubbleAtRef.current = now;
            showBubble(
              pickDialogueLine("physicsReactions", {
                personality: personalityRef.current,
                subKey: "fling",
                overrides: overridesRef.current,
              }),
              { durationMs: 3000 }
            );
          }
        } else {
          moodRef.current = "petting";
        }
      }
    };

    const unsubX = vx.on("change", updatePhysics);
    const unsubY = vy.on("change", updatePhysics);
    return () => {
      unsubX();
      unsubY();
    };
  }, [mounted, config.isSleeping, vx, vy, x, y, bounds, showBubble, triggerShakeSequence]);

  const glideToTarget = useCallback(
    (targetSelector) => {
      if (!targetSelector || typeof document === "undefined") return;
      const el = document.querySelector(targetSelector);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const preferLeft = rect.left > window.innerWidth * 0.55;
      const desiredX = preferLeft ? rect.left - size - 16 : rect.right + 16;
      const desiredY = rect.top + rect.height / 2 - size / 2;

      const { cx, cy } = clampToBounds(desiredX, desiredY, bounds);
      animate(x, cx, { type: "spring", stiffness: 220, damping: 24 });
      animate(y, cy, { type: "spring", stiffness: 220, damping: 24 });
    },
    [bounds, clampToBounds, size, x, y]
  );

  // Listen to global companion:react and companion:shake events
  useEffect(() => {
    if (!mounted) return;
    const handleReact = (e) => {
      const {
        mood = "celebrating",
        text,
        message,
        targetSelector = "",
        durationMs = 5200,
      } = e.detail || {};

      setIsSleeping(false);
      moodRef.current = mood;
      clearTimeout(moodTimeoutRef.current);
      moodTimeoutRef.current = setTimeout(() => {
        if (!isDraggingRef.current && !isShakeSequenceRef.current) {
          moodRef.current = "idle";
        }
      }, Math.min(durationMs, 3600));

      if (targetSelector) {
        glideToTarget(targetSelector);
      }

      const finalText = text || message;
      if (finalText) {
        showBubble(finalText, { durationMs });
      }
    };

    const handleShake = () => {
      setIsSleeping(false);
      triggerShakeSequence();
    };

    window.addEventListener("companion:react", handleReact);
    window.addEventListener("companion:shake", handleShake);
    return () => {
      window.removeEventListener("companion:react", handleReact);
      window.removeEventListener("companion:shake", handleShake);
    };
  }, [mounted, glideToTarget, setIsSleeping, showBubble, triggerShakeSequence]);

  // Global Pointer Hover Sensor (450ms dwell debounce, >= 6s cooldown)
  useEffect(() => {
    if (!mounted || config.isSleeping || !enableHoverSensor || !config.hoverReactionsEnabled || isTourLocked) return;

    const handlePointerMove = (e) => {
      if (isDraggingRef.current) return;
      const target = e.target?.closest?.(
        "[data-companion-hint], [data-companion-label], [data-companion-pdf], [data-companion-ui], [data-companion-target]"
      );
      if (!target) {
        if (lastHoverElRef.current) {
          lastHoverElRef.current = null;
          clearTimeout(hoverDwellTimeoutRef.current);
          hoverDirRef.current = { x: 0, y: 0, active: false };
          if (moodRef.current === "curious") {
            moodRef.current = "idle";
          }
        }
        return;
      }

      if (target === lastHoverElRef.current) return;
      lastHoverElRef.current = target;
      clearTimeout(hoverDwellTimeoutRef.current);

      hoverDwellTimeoutRef.current = setTimeout(() => {
        if (isDraggingRef.current || isMenuOpen || isShakeSequenceRef.current) return;
        const now = Date.now();
        if (now - lastHoverBubbleAtRef.current < 6000) return;

        const rect = target.getBoundingClientRect();
        const blobCx = x.get() + size / 2;
        const blobCy = y.get() + size / 2;
        const dx = rect.left + rect.width / 2 - blobCx;
        const dy = rect.top + rect.height / 2 - blobCy;
        const dist = Math.hypot(dx, dy) || 1;

        hoverDirRef.current = {
          x: dx / dist,
          y: -(dy / dist),
          active: true,
        };
        moodRef.current = "curious";
        clearTimeout(moodTimeoutRef.current);
        moodTimeoutRef.current = setTimeout(() => {
          hoverDirRef.current = { x: 0, y: 0, active: false };
          if (!isDraggingRef.current && moodRef.current === "curious") {
            moodRef.current = "idle";
          }
        }, 3400);

        const hintType = target.getAttribute("data-companion-hint");
        const isPdf = hintType === "pdf" || target.hasAttribute("data-companion-pdf");
        const label =
          target.getAttribute("data-companion-label") ||
          target.getAttribute("title") ||
          target.textContent?.trim()?.slice(0, 36) ||
          "this item";

        lastHoverBubbleAtRef.current = now;
        showBubble(
          pickDialogueLine(isPdf ? "pdfHover" : "uiHover", {
            personality: personalityRef.current,
            label,
            overrides: overridesRef.current,
          }),
          { durationMs: 4200 }
        );
      }, 450);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => {
      clearTimeout(hoverDwellTimeoutRef.current);
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, [
    mounted,
    config.isSleeping,
    config.hoverReactionsEnabled,
    enableHoverSensor,
    isMenuOpen,
    isTourLocked,
    size,
    x,
    y,
    showBubble,
  ]);

  // Periodic Idle Thoughts (every 18–28s)
  useEffect(() => {
    if (!mounted || config.isSleeping || !enableIdleThoughts || !config.idleThoughtsEnabled || isTourLocked) return;
    let timerId = null;

    const scheduleNext = () => {
      const delay = 18000 + Math.random() * 10000;
      timerId = setTimeout(() => {
        if (
          !isDraggingRef.current &&
          !isMenuOpen &&
          !isShakeSequenceRef.current &&
          moodRef.current === "idle"
        ) {
          moodRef.current = "thinking";
          clearTimeout(moodTimeoutRef.current);
          moodTimeoutRef.current = setTimeout(() => {
            if (!isDraggingRef.current && moodRef.current === "thinking") {
              moodRef.current = "idle";
            }
          }, 4800);

          showBubble(
            pickDialogueLine("idleThoughts", {
              personality: personalityRef.current,
              overrides: overridesRef.current,
            }),
            { isThought: true, durationMs: 5000 }
          );
        }
        scheduleNext();
      }, delay);
    };

    scheduleNext();
    return () => clearTimeout(timerId);
  }, [
    mounted,
    config.isSleeping,
    config.idleThoughtsEnabled,
    enableIdleThoughts,
    isMenuOpen,
    showBubble,
  ]);

  const handleGuidedTour = () => {
    setIsMenuOpen(false);
    if (typeof onStartTour === "function") {
      onStartTour();
      return;
    }
    moodRef.current = "celebrating";
    setTimeout(() => {
      if (!isDraggingRef.current && !isShakeSequenceRef.current) {
        moodRef.current = "idle";
      }
    }, 2400);
    showBubble(`Drag me around, hover items for tips, or shake me to see stars!`, {
      durationMs: 4200,
    });
  };

function rectsOverlap(a, b, pad = 10) {
  if (!a || !b) return false;
  return !(
    a.right + pad < b.left ||
    a.left - pad > b.right ||
    a.bottom + pad < b.top ||
    a.top - pad > b.bottom
  );
}

function computeTourBubbleCoords(orbX, orbY, size, targetRect) {
  const winW = typeof window !== "undefined" ? window.innerWidth : 1280;
  const winH = typeof window !== "undefined" ? window.innerHeight : 800;
  const bw = 320; // w-80
  const bh = 215; // estimated height
  const gap = 14;

  const candidates = [
    // Right of Nexo
    { left: orbX + size + gap, top: Math.max(16, Math.min(winH - bh - 16, orbY - 12)) },
    // Left of Nexo
    { left: orbX - bw - gap, top: Math.max(16, Math.min(winH - bh - 16, orbY - 12)) },
    // Below Nexo
    { left: Math.max(16, Math.min(winW - bw - 16, orbX + size / 2 - bw / 2)), top: orbY + size + gap },
    // Above Nexo
    { left: Math.max(16, Math.min(winW - bw - 16, orbX + size / 2 - bw / 2)), top: orbY - bh - gap },
  ];

  for (const c of candidates) {
    const inBounds =
      c.left >= 12 &&
      c.left + bw <= winW - 12 &&
      c.top >= 64 &&
      c.top + bh <= winH - 12;
    if (!inBounds) continue;
    const bubbleRect = { left: c.left, top: c.top, right: c.left + bw, bottom: c.top + bh };
    if (!rectsOverlap(bubbleRect, targetRect, 14)) {
      return c;
    }
  }

  // Fallback: clamp best candidate inside viewport
  const fallback = candidates.find(
    (c) => c.left >= 12 && c.left + bw <= winW - 12 && c.top >= 64 && c.top + bh <= winH - 12
  ) || {
    left: Math.max(16, Math.min(winW - bw - 16, orbX - bw - gap)),
    top: Math.max(64, Math.min(winH - bh - 16, orbY - bh - gap)),
  };
  return fallback;
}

  const [tourBubbleCoords, setTourBubbleCoords] = useState({ left: 24, top: 120 });

  useEffect(() => {
    if (!tourBubble) return;
    const syncCoords = () => {
      setTourBubbleCoords(
        computeTourBubbleCoords(x.get(), y.get(), size, tourBubble.targetRect || null)
      );
    };
    syncCoords();
    const unsubX = x.on("change", syncCoords);
    const unsubY = y.on("change", syncCoords);
    window.addEventListener("resize", syncCoords);
    return () => {
      unsubX();
      unsubY();
      window.removeEventListener("resize", syncCoords);
    };
  }, [tourBubble, size, x, y]);

  if (!mounted) return null;

  if (config.isSleeping) {
    return (
      <div className="fixed bottom-5 right-5 z-50 pointer-events-auto">
        <button
          type="button"
          onClick={() => {
            setIsSleeping(false);
            moodRef.current = "celebrating";
            setTimeout(() => {
              moodRef.current = "idle";
            }, 1400);
          }}
          title={`Wake up ${name}`}
          aria-label={`Wake up ${name} companion`}
          className="w-11 h-11 rounded-full bg-gradient-to-br from-[#5B5CE6] to-[#38BDF8] text-white shadow-lg border border-white/40 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          <Sparkles size={18} />
        </button>
      </div>
    );
  }

  const isTourOrSpotActive = Boolean(tourBubble || activeSpotlight?.active);

  return (
    <div
      className={`fixed inset-0 pointer-events-none overflow-hidden ${
        isTourOrSpotActive ? "z-[90]" : "z-50"
      }`}
    >
      {/* Volumetric Spotlight Beam Rig (when standalone spotlightTarget is active without tourBubble) */}
      {beamGeom && !tourBubble && !activeSpotlight?.fromTour && (
        <svg
          className="fixed inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="companion-spotlight-grad"
              x1={beamGeom.ox}
              y1={beamGeom.oy}
              x2={(beamGeom.p1x + beamGeom.p2x) / 2}
              y2={(beamGeom.p1y + beamGeom.p2y) / 2}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.42" />
              <stop offset="55%" stopColor="#818CF8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <polygon
            points={`${beamGeom.ox},${beamGeom.oy} ${beamGeom.p1x},${beamGeom.p1y} ${beamGeom.p2x},${beamGeom.p2y}`}
            fill="url(#companion-spotlight-grad)"
          />
        </svg>
      )}

      <motion.div
        ref={orbRef}
        data-companion-orb
        drag={!isMenuOpen && !isTourLocked}
        dragMomentum
        dragElastic={0.08}
        dragConstraints={{
          left: bounds.minX,
          right: bounds.maxX,
          top: bounds.minY,
          bottom: bounds.maxY,
        }}
        onPointerDown={(e) => {
          if (e.target?.closest?.('[data-bubble-dismiss="true"]')) {
            e.stopPropagation();
            return;
          }
          pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (isTourLocked) return;
          if (e.target?.closest?.('[data-bubble-dismiss="true"]')) {
            e.stopPropagation();
            return;
          }
          const dist = Math.hypot(
            e.clientX - pointerDownPosRef.current.x,
            e.clientY - pointerDownPosRef.current.y
          );
          if (dist < 6) {
            setPopoverPlacement(computePlacement());
            setStatusMood(moodRef.current || "idle");
            setIsMenuOpen((prev) => !prev);
            pokeCountRef.current += 1;
            if (pokeCountRef.current >= 3) {
              pokeCountRef.current = 0;
              const isAgg = config.personality === "aggressive";
              moodRef.current = isAgg ? "aggressive" : "petting";
              setStatusMood(moodRef.current);
              setTimeout(() => {
                if (!isDraggingRef.current && !isShakeSequenceRef.current) {
                  moodRef.current = "idle";
                  setStatusMood("idle");
                }
              }, 1600);
              showBubble(
                pickDialogueLine("physicsReactions", {
                  personality: config.personality,
                  subKey: "poke",
                  overrides: overridesRef.current,
                }),
                { durationMs: 3600 }
              );
            }
          }
        }}
        onDragStart={() => {
          isDraggingRef.current = true;
          dragDistanceRef.current = 0;
          peakSpeedRef.current = 0;
          flipTimestampsRef.current = [];
          lastDirRef.current = { vx: 0, vy: 0 };
          setIsMenuOpen(false);
        }}
        onDrag={(_, info) => {
          dragDistanceRef.current += Math.hypot(info.delta.x, info.delta.y);
        }}
        onDragEnd={() => {
          isDraggingRef.current = false;
          wallSquishRef.current = { left: 0, right: 0, top: 0, bottom: 0 };

          const { cx, cy } = clampToBounds(x.get(), y.get(), bounds);
          animate(x, cx, { type: "spring", stiffness: 260, damping: 24 });
          animate(y, cy, { type: "spring", stiffness: 260, damping: 24 });

          if (!isShakeSequenceRef.current) {
            if (peakSpeedRef.current >= 950 && flipTimestampsRef.current.length >= 2) {
              triggerShakeSequence();
            } else {
              moodRef.current = "idle";
              setStatusMood("idle");
            }
          }
        }}
        style={{ x, y, width: size, height: size }}
        className="absolute top-0 left-0 pointer-events-auto cursor-grab active:cursor-grabbing select-none"
      >
        <div className="relative w-full h-full">
          {/* Soft radial colored drop-shadow that scales & fades inversely with levitation bob */}
          <div
            ref={shadowRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 mx-auto -bottom-1.5 w-16 h-4 rounded-full blur-md opacity-45"
            style={{
              background:
                "radial-gradient(circle, #5B5CE6 0%, #38BDF8 55%, transparent 78%)",
            }}
          />
          <SoftBodyBlobRig
            moodRef={moodRef}
            velocityRef={velocityRef}
            wallSquishRef={wallSquishRef}
            hoverDirRef={hoverDirRef}
            cursorRef={cursorRef}
            spotlightDirRef={spotlightDirRef}
            personalityRef={personalityRef}
            skinRef={skinRef}
            shadowRef={shadowRef}
          />
        </div>

        {/* Speech / Thought Bubble (suppressed during active tourBubble) */}
        <AnimatePresence>
          {bubble?.text && !isMenuOpen && !tourBubble && (
            <motion.div
              initial={{ opacity: 0, y: popoverPlacement.placeBelow ? -6 : 6, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: popoverPlacement.placeBelow ? -4 : 4, scale: 0.94 }}
              transition={{ duration: 0.18 }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              className={`absolute w-64 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#E6E2DA] shadow-[0_14px_34px_-10px_rgba(28,25,23,0.18)] p-3 text-xs text-[#1C1917] leading-relaxed ${
                popoverPlacement.placeBelow ? "top-full mt-2" : "bottom-full mb-2"
              } ${popoverPlacement.alignRight ? "right-0" : "left-0"}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className={bubble.isThought ? "italic text-[#44403C]" : "font-medium"}>
                  {bubble.text}
                </p>
                <button
                  type="button"
                  data-bubble-dismiss="true"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    isDraggingRef.current = false;
                    clearTimeout(bubbleTimeoutRef.current);
                    setBubble(null);
                    if (
                      orbRef.current &&
                      typeof e.nativeEvent?.pointerId === "number" &&
                      orbRef.current.hasPointerCapture?.(e.nativeEvent.pointerId)
                    ) {
                      orbRef.current.releasePointerCapture(e.nativeEvent.pointerId);
                    }
                    e.currentTarget?.blur?.();
                  }}
                  className="p-0.5 text-[#8C857B] hover:text-[#1C1917] cursor-pointer shrink-0"
                  aria-label="Dismiss message"
                >
                  <X size={12} />
                </button>
              </div>
              <div
                className={`absolute w-3 h-3 rotate-45 bg-white border-[#E6E2DA] ${
                  popoverPlacement.placeBelow
                    ? "-top-1.5 border-l border-t"
                    : "-bottom-1.5 border-r border-b"
                } ${popoverPlacement.alignRight ? "right-6" : "left-6"}`}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Elevated Studio Control Popover (sibling outside drag container) */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, y: popoverPlacement.placeBelow ? -6 : 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: popoverPlacement.placeBelow ? -6 : 6, scale: 0.95 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={popoverCoords}
            className="fixed z-50 w-72 pointer-events-auto rounded-2xl bg-white/95 backdrop-blur-xl border border-[#E6E2DA] shadow-[0_20px_50px_-12px_rgba(28,25,23,0.22)] p-3.5 space-y-3 text-xs text-[#1C1917]"
          >
              {/* Header with Live Status Pill + Sleep / Close */}
              <div className="flex items-center justify-between pb-2.5 border-b border-[#E6E2DA]">
                <div className="flex items-center gap-2">
                  <Sparkles size={13} className="text-[#5B5CE6]" />
                  <span className="font-bold text-xs tracking-tight">{name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono font-semibold uppercase tracking-wider ${
                      statusMood === "angry"
                        ? "bg-red-100 text-red-700"
                        : statusMood === "dizzy"
                          ? "bg-amber-100 text-amber-700"
                          : statusMood === "curious"
                            ? "bg-sky-100 text-sky-700"
                            : "bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    {statusMood}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      setBubble(null);
                      setIsSleeping(true);
                    }}
                    title="Sleep / Minimize"
                    aria-label="Sleep companion"
                    className="p-1 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <Moon size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMenuOpen(false)}
                    title="Close"
                    aria-label="Close customizer"
                    className="p-1 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              {/* Aura Swatch Circles */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                    Aura Style
                  </span>
                  <span className="text-[10px] font-medium text-[#78716C]">
                    {COMPANION_AURAS[config.skin]?.label || "Gel Indigo"}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 pt-0.5">
                  {Object.values(COMPANION_AURAS).map((preset) => {
                    const isActive = config.skin === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSkin(preset.id)}
                        title={preset.label}
                        aria-label={`Select ${preset.label} aura`}
                        className={`w-7 h-7 rounded-full cursor-pointer transition-transform active:scale-95 ${
                          isActive
                            ? "ring-2 ring-offset-2 ring-[#1C1917] scale-105"
                            : "opacity-80 hover:opacity-100 hover:scale-105"
                        }`}
                        style={{
                          background:
                            preset.id === "auto"
                              ? "conic-gradient(from 45deg, #5B5CE6, #38BDF8, #D95D39, #F59E0B, #5B5CE6)"
                              : `radial-gradient(circle at 30% 30%, ${preset.crown}, ${preset.color} 60%, ${preset.underBounce})`,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Segmented Personality Pills */}
              <div className="space-y-1.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Personality
                </span>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#F5F3EF] border border-[#E6E2DA]">
                  {COMPANION_PERSONALITIES.map((p) => {
                    const active = config.personality === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPersonality(p.id)}
                        className={`py-1 rounded-lg text-[10px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? "bg-white text-[#1C1917] shadow-sm"
                            : "text-[#78716C] hover:text-[#1C1917]"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggle Switches */}
              <div className="space-y-1.5 pt-1 border-t border-[#E6E2DA]">
                <button
                  type="button"
                  onClick={toggleIdleThoughts}
                  className="w-full flex items-center justify-between px-1.5 py-1 rounded-lg hover:bg-[#FAF9F6] text-[11px] font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-[#44403C]">
                    <MessageCircle size={12} className="text-[#5B5CE6]" />
                    <span>Idle Thoughts</span>
                  </span>
                  <span
                    className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                      config.idleThoughtsEnabled ? "bg-[#5B5CE6] justify-end" : "bg-[#D6D3CD] justify-start"
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleHoverReactions}
                  className="w-full flex items-center justify-between px-1.5 py-1 rounded-lg hover:bg-[#FAF9F6] text-[11px] font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-[#44403C]">
                    <MousePointerClick size={12} className="text-[#5B5CE6]" />
                    <span>Hover Reactions</span>
                  </span>
                  <span
                    className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                      config.hoverReactionsEnabled ? "bg-[#5B5CE6] justify-end" : "bg-[#D6D3CD] justify-start"
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                  </span>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 gap-1.5 pt-1 border-t border-[#E6E2DA]">
                <button
                  type="button"
                  onClick={() => {
                    setStatusMood("dizzy");
                    triggerShakeSequence();
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FAF9F6] hover:bg-[#F2EFE9] border border-[#E6E2DA] text-[11px] font-semibold text-[#1C1917] cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <Zap size={12} className="text-[#F59E0B]" />
                  <span>Test Shake (3s Dizzy → Angry)</span>
                </button>
                <button
                  type="button"
                  onClick={handleGuidedTour}
                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#5B5CE6] hover:bg-[#4F46E5] text-[11px] font-semibold text-white cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <Compass size={12} />
                  <span>Start Interactive Tour</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Unified Companion Tour Bubble (renders in place of idle bubble during guided tour) */}
        <AnimatePresence mode="wait">
          {tourBubble && !isMenuOpen && (
            <motion.div
              key={`tour-step-${tourBubble.stepIndex}`}
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={{ left: tourBubbleCoords.left, top: tourBubbleCoords.top }}
              className="fixed z-[92] w-80 pointer-events-auto bg-[#FFFFFF] border border-[#E6E2DA] shadow-[0_20px_50px_rgba(0,0,0,0.45)] rounded-2xl p-4 text-[#1C1917]"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFF1EB] text-[#D95D39] font-mono text-[10px] font-bold uppercase tracking-wider">
                  <Sparkles size={11} />
                  <span>
                    STEP {tourBubble.stepIndex + 1} / {tourBubble.totalSteps}
                  </span>
                </span>
              </div>

              <h3 className="text-sm font-bold text-[#1C1917] mb-1.5">
                {tourBubble.title}
              </h3>
              <p className="text-xs text-[#57534E] leading-relaxed mb-4">
                {tourBubble.description}
              </p>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E6E2DA]">
                <button
                  type="button"
                  disabled={tourBubble.stepIndex === 0}
                  onClick={tourBubble.onBack}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    tourBubble.stepIndex === 0
                      ? "opacity-40 cursor-not-allowed border-[#E6E2DA] text-[#A8A29E]"
                      : "border-[#E6E2DA] text-[#44403C] hover:bg-[#FAF9F6] cursor-pointer"
                  }`}
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={tourBubble.onNext}
                  className="px-4 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-xs font-semibold cursor-pointer active:scale-95 transition-transform"
                >
                  {tourBubble.isLast ? "Finish Tour" : "Next →"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
    </div>
  );
}
