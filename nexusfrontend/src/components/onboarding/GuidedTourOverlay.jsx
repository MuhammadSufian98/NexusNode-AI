"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { X, ArrowLeft, ArrowRight, Sparkles, Lock } from "lucide-react";
import { useCompanion } from "@/components/companion";
import { useDocumentStore, useChatStore, useUiStore, useAuth } from "@/store";
import {
  TUTORIAL_DOC_ID,
  TUTORIAL_CONVERSATION_ID,
  DUMMY_RESEARCH_PAPER,
  DUMMY_CONVERSATION,
  DUMMY_TUTORIAL_MESSAGES,
} from "./dummyTutorialData";

const TOUR_STEPS = [
  {
    id: "vault",
    targetSelector: '[data-tour-target="tutorial-dummy-doc"]',
    tagLabel: "Research Paper.pdf • Local ONNX",
    title: "Privacy-First PDF Vault",
    description:
      "Your PDFs are chunked and embedded locally via ONNX MiniLM-L6-v2—raw document text never leaves your server.",
  },
  {
    id: "chat-session",
    targetSelector: '[data-tour-target="tutorial-chat-stream"]',
    tagLabel: "Grounded AI Chat",
    title: "Grounded AI Chat Workspace",
    description:
      "Ask questions across single or multiple PDFs using hybrid Dense + BM25 retrieval.",
  },
  {
    id: "citations",
    targetSelector:
      '[data-tour-target="tutorial-citation-pill"], [data-tour-target="tutorial-citation"]',
    tagLabel: "Research Paper.pdf • Page 4",
    title: "Verified [Doc • Page X] Citations",
    description:
      "Every claim maps directly to its exact source page, while out-of-scope queries abstain with 100% precision.",
  },
  {
    id: "structure-tree",
    targetSelector: '[data-nexo-target="structure-tree"]',
    tagLabel: "Structure Tree",
    title: "Semantic Topic Knowledge Tree",
    description:
      "Explore any PDF as an interactive topic hierarchy with page-scoped RAG queries.",
  },
  {
    id: "finish",
    targetSelector: null,
    tagLabel: null,
    title: "Ready to Explore",
    description:
      "You're all set! Start exploring your private PDF vault and grounded AI workspace with Nexo.",
  },
];

const CUTOUT_PADDING = 8;

function findVisibleTarget(selector) {
  if (!selector || typeof document === "undefined") return null;
  const nodes = document.querySelectorAll(selector);
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { el, rect: r };
    }
  }
  return null;
}

function computeBeamPolygon(orbRect, targetRect) {
  if (!orbRect || !targetRect) return null;
  const eyeX = orbRect.left + orbRect.width * 0.5;
  const eyeY = orbRect.top + orbRect.height * 0.44;
  const targetCx = targetRect.left + targetRect.width * 0.5;
  const targetCy = targetRect.top + targetRect.height * 0.5;

  const dx = targetCx - eyeX;
  const dy = targetCy - eyeY;
  const dist = Math.hypot(dx, dy) || 1;
  const angle = Math.atan2(dy, dx);
  const perpX = -Math.sin(angle);
  const perpY = Math.cos(angle);
  const halfSpread = Math.min(targetRect.width, targetRect.height) * 0.48;
  const spread = Math.max(22, Math.min(86, halfSpread, dist * 0.45));

  return {
    eyeX,
    eyeY,
    targetCx,
    targetCy,
    p1x: targetCx + perpX * spread,
    p1y: targetCy + perpY * spread,
    p2x: targetCx - perpX * spread,
    p2y: targetCy - perpY * spread,
  };
}

function computeFloatingTagPos(targetRect, orbRect) {
  if (!targetRect || typeof window === "undefined") return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const tagMaxW = 240;
  const tagH = 32;
  const dockSafeBottom = vh - 160;

  let left = Math.max(12, Math.min(vw - tagMaxW - 12, targetRect.left));
  let top = targetRect.top - tagH - 12;

  if (top < 56) {
    top = targetRect.bottom + 12;
  }
  if (top + tagH > dockSafeBottom) {
    top = Math.max(56, targetRect.top - tagH - 12);
  }
  if (top + tagH > dockSafeBottom) {
    top = Math.max(56, dockSafeBottom - tagH - 8);
  }

  if (orbRect) {
    const overlapsOrb =
      left < orbRect.right + 12 &&
      left + tagMaxW > orbRect.left - 12 &&
      top < orbRect.bottom + 12 &&
      top + tagH > orbRect.top - 12;
    if (overlapsOrb) {
      left =
        orbRect.left > vw * 0.5
          ? Math.max(12, orbRect.left - tagMaxW - 16)
          : Math.min(vw - tagMaxW - 12, orbRect.right + 16);
    }
  }

  return { left, top };
}

export default function GuidedTourOverlay({ isOpen, onClose }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [orbRect, setOrbRect] = useState(null);
  const [lockNotice, setLockNotice] = useState(false);

  const {
    nudge,
    react,
    setSpotlightTarget,
    clearSpotlight,
    clearTourBubble,
    setIsSleeping,
  } = useCompanion();

  const setActiveSection = useUiStore((s) => s.setActiveSection);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const closeCitationPreview = useUiStore((s) => s.closeCitationPreview);
  const setIsPdfFocusMode = useUiStore((s) => s.setIsPdfFocusMode);
  const setIsTutorialActive = useUiStore((s) => s.setIsTutorialActive);
  const setShowTutorial = useAuth((s) => s.setShowTutorial);

  const snapshotRef = useRef(null);
  const hasInjectedRef = useRef(false);
  const lockNoticeTimerRef = useRef(null);

  const triggerBlockedNotice = useCallback(
    (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      setLockNotice(true);
      clearTimeout(lockNoticeTimerRef.current);
      lockNoticeTimerRef.current = setTimeout(() => {
        setLockNotice(false);
      }, 2800);
      react({
        mood: "curious",
        text: "Complete or skip the tour first to interact with citations and tools!",
        durationMs: 2600,
      });
    },
    [react]
  );

  useEffect(() => {
    return () => clearTimeout(lockNoticeTimerRef.current);
  }, []);

  const captureSnapshotIfNeeded = useCallback(() => {
    if (snapshotRef.current) return;
    const docState = useDocumentStore.getState();
    const chatState = useChatStore.getState();
    const uiState = useUiStore.getState();

    snapshotRef.current = {
      documents: (docState.documents || []).filter(
        (d) => (d.id || d._id) !== TUTORIAL_DOC_ID
      ),
      selectedDocument:
        docState.selectedDocument?.id === TUTORIAL_DOC_ID
          ? null
          : docState.selectedDocument,
      selectedDocumentIds: (docState.selectedDocumentIds || []).filter(
        (id) => id !== TUTORIAL_DOC_ID
      ),
      documentGroups: docState.documentGroups || [],
      activeGroupId: docState.activeGroupId ?? null,
      messages: chatState.messages || [],
      conversationsList: (chatState.conversationsList || []).filter(
        (c) => (c.id || c._id) !== TUTORIAL_CONVERSATION_ID
      ),
      conversations: (chatState.conversations || []).filter(
        (c) => (c.id || c._id) !== TUTORIAL_CONVERSATION_ID
      ),
      webConversations: chatState.webConversations || [],
      workspaceMode: chatState.workspaceMode || "pdf",
      activeConversationId:
        chatState.activeConversationId === TUTORIAL_CONVERSATION_ID
          ? null
          : chatState.activeConversationId ?? null,
      conversationId:
        chatState.conversationId === TUTORIAL_CONVERSATION_ID
          ? null
          : chatState.conversationId ?? null,
      activeSection: uiState.activeSection || "chat",
    };
  }, []);

  const injectDummyVault = useCallback(() => {
    captureSnapshotIfNeeded();
    setIsTutorialActive(true);
    closeCitationPreview();
    setIsPdfFocusMode(false);

    useDocumentStore.setState({
      documents: [DUMMY_RESEARCH_PAPER],
      documentGroups: [],
      activeGroupId: null,
      selectedDocument: DUMMY_RESEARCH_PAPER,
      selectedDocumentIds: [TUTORIAL_DOC_ID],
    });

    useChatStore.setState({
      conversationsList: [DUMMY_CONVERSATION],
      conversations: [DUMMY_CONVERSATION],
      webConversations: [],
      workspaceMode: "pdf",
      activeConversationId: TUTORIAL_CONVERSATION_ID,
      conversationId: TUTORIAL_CONVERSATION_ID,
      messages: DUMMY_TUTORIAL_MESSAGES,
    });

    hasInjectedRef.current = true;
  }, [
    captureSnapshotIfNeeded,
    closeCitationPreview,
    setIsPdfFocusMode,
    setIsTutorialActive,
  ]);

  const loadDummyChatSession = useCallback(() => {
    injectDummyVault();
    useDocumentStore.setState({
      selectedDocument: DUMMY_RESEARCH_PAPER,
      selectedDocumentIds: [TUTORIAL_DOC_ID],
    });
    useChatStore.setState({
      workspaceMode: "pdf",
      conversationsList: [DUMMY_CONVERSATION],
      conversations: [DUMMY_CONVERSATION],
      activeConversationId: TUTORIAL_CONVERSATION_ID,
      conversationId: TUTORIAL_CONVERSATION_ID,
      messages: DUMMY_TUTORIAL_MESSAGES,
    });
  }, [injectDummyVault]);

  const restoreRealWorkspace = useCallback(() => {
    setIsTutorialActive(false);
    const snap = snapshotRef.current;
    if (snap) {
      useDocumentStore.setState({
        documents: snap.documents,
        selectedDocument: snap.selectedDocument,
        selectedDocumentIds: snap.selectedDocumentIds,
        documentGroups: snap.documentGroups,
        activeGroupId: snap.activeGroupId,
      });
      useChatStore.setState({
        messages: snap.messages,
        conversationsList: snap.conversationsList,
        conversations: snap.conversations,
        webConversations: snap.webConversations,
        workspaceMode: snap.workspaceMode,
        activeConversationId: snap.activeConversationId,
        conversationId: snap.conversationId,
      });
      if (snap.activeSection && snap.activeSection !== "settings") {
        setActiveSection(snap.activeSection);
      } else {
        setActiveSection("chat");
      }
      if (!snap.documents || snap.documents.length === 0) {
        useDocumentStore.getState().fetchDocuments({ silent: true });
      }
    } else {
      const docState = useDocumentStore.getState();
      useDocumentStore.setState({
        documents: (docState.documents || []).filter(
          (d) => (d.id || d._id) !== TUTORIAL_DOC_ID
        ),
      });
      useDocumentStore.getState().fetchDocuments({ silent: true });
    }
    snapshotRef.current = null;
    hasInjectedRef.current = false;
  }, [setActiveSection, setIsTutorialActive]);

  const finishTour = useCallback(
    (celebrate = false) => {
      setShowTutorial(false);
      clearSpotlight();
      clearTourBubble();
      restoreRealWorkspace();
      if (celebrate) {
        react({
          mood: "happy",
          text: "You're ready! Drag me around, hover over PDFs, or shake me if you dare!",
          durationMs: 5200,
        });
      }
      setStepIndex(0);
      setTargetRect(null);
      setOrbRect(null);
      setLockNotice(false);
      onClose?.();
    },
    [
      clearSpotlight,
      clearTourBubble,
      onClose,
      react,
      restoreRealWorkspace,
      setShowTutorial,
    ]
  );

  // Initialize sandbox on open; clean up on close/unmount
  useEffect(() => {
    if (!isOpen) return;
    setShowTutorial(false);
    setIsSleeping(false);
    clearTourBubble();
    injectDummyVault();
    return () => {
      clearSpotlight();
      clearTourBubble();
      if (hasInjectedRef.current) {
        restoreRealWorkspace();
      }
      setStepIndex(0);
      setLockNotice(false);
    };
  }, [
    isOpen,
    setShowTutorial,
    setIsSleeping,
    injectDummyVault,
    clearSpotlight,
    clearTourBubble,
    restoreRealWorkspace,
  ]);

  const step = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  // Synchronized step transition: run onEnterStep -> wait 120ms + rAF -> lock spotlight & gaze
  useEffect(() => {
    if (!isOpen) return;

    clearTourBubble();

    if (step.id === "vault") {
      injectDummyVault();
      setActiveSection("documents");
      if (typeof window !== "undefined" && window.innerWidth < 768) {
        setSidebarOpen(false);
      }
    } else if (
      step.id === "chat-session" ||
      step.id === "citations" ||
      step.id === "structure-tree"
    ) {
      loadDummyChatSession();
      setActiveSection("chat");
      if (typeof window !== "undefined" && window.innerWidth < 768) {
        setSidebarOpen(false);
      }
    } else if (step.id === "finish") {
      clearSpotlight();
      react({
        mood: "happy",
        text: "All 5 steps complete! Click Start Exploring to enter your workspace.",
        durationMs: 4200,
      });
    }

    let rafId = null;
    let lastSig = "";

    const syncRects = () => {
      const orbEl = document.querySelector("[data-companion-orb]");
      const nextOrb = orbEl ? orbEl.getBoundingClientRect() : null;

      let nextTarget = null;
      if (step.targetSelector) {
        const match = findVisibleTarget(step.targetSelector);
        if (match) {
          nextTarget = match.el.getBoundingClientRect();
        }
      }

      const sig = `${Math.round(nextOrb?.left || 0)},${Math.round(nextOrb?.top || 0)}|${Math.round(nextTarget?.left || 0)},${Math.round(nextTarget?.top || 0)},${Math.round(nextTarget?.width || 0)},${Math.round(nextTarget?.height || 0)}`;
      if (sig !== lastSig) {
        lastSig = sig;
        if (nextOrb) {
          setOrbRect({
            left: nextOrb.left,
            top: nextOrb.top,
            width: nextOrb.width,
            height: nextOrb.height,
          });
        }
        if (nextTarget && nextTarget.width > 0 && nextTarget.height > 0) {
          const rectObj = {
            left: nextTarget.left,
            top: nextTarget.top,
            right: nextTarget.right,
            bottom: nextTarget.bottom,
            width: nextTarget.width,
            height: nextTarget.height,
          };
          setTargetRect(rectObj);
          setSpotlightTarget({
            x: nextTarget.left,
            y: nextTarget.top,
            width: nextTarget.width,
            height: nextTarget.height,
            active: true,
            fromTour: true,
          });
        } else {
          setTargetRect(null);
          clearSpotlight();
        }
      }
      rafId = requestAnimationFrame(syncRects);
    };

    const mountDelayTimer = setTimeout(() => {
      rafId = requestAnimationFrame(syncRects);
      if (step.targetSelector) {
        nudge({
          targetSelector: step.targetSelector,
          mood: "curious",
          durationMs: 4200,
        });
      }
    }, 120);

    return () => {
      clearTimeout(mountDelayTimer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    isOpen,
    step,
    injectDummyVault,
    loadDummyChatSession,
    setActiveSection,
    setSidebarOpen,
    setSpotlightTarget,
    clearSpotlight,
    clearTourBubble,
    nudge,
    react,
  ]);

  const floatingTagPos = useMemo(
    () => computeFloatingTagPos(targetRect, orbRect),
    [targetRect, orbRect]
  );

  if (!isOpen) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const cutout = targetRect
    ? {
        x: Math.max(4, targetRect.left - CUTOUT_PADDING),
        y: Math.max(4, targetRect.top - CUTOUT_PADDING),
        width: targetRect.width + CUTOUT_PADDING * 2,
        height: targetRect.height + CUTOUT_PADDING * 2,
      }
    : null;

  const orbCenter = orbRect
    ? {
        cx: orbRect.left + orbRect.width * 0.5,
        cy: orbRect.top + orbRect.height * 0.5,
        r: Math.max(orbRect.width, orbRect.height) * 0.5 + 18,
      }
    : null;

  const beam = computeBeamPolygon(orbRect, targetRect);

  return (
    <div
      className="fixed inset-0 z-[75] pointer-events-auto"
      onClick={triggerBlockedNotice}
    >
      {/* Dual-Cutout Dark Vignette + Live Eye-Origin Volumetric Light Beam */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="nexus-orb-mask-grad" cx="50%" cy="50%" r="50%">
            <stop offset="55%" stopColor="black" />
            <stop offset="100%" stopColor="white" />
          </radialGradient>

          <mask id="nexus-guided-tour-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {cutout && (
              <rect
                x={cutout.x}
                y={cutout.y}
                width={cutout.width}
                height={cutout.height}
                rx="14"
                ry="14"
                fill="black"
              />
            )}
            {orbCenter && (
              <circle
                cx={orbCenter.cx}
                cy={orbCenter.cy}
                r={orbCenter.r}
                fill="url(#nexus-orb-mask-grad)"
              />
            )}
          </mask>

          {beam && (
            <linearGradient
              id="nexus-eye-beam-grad"
              x1={beam.eyeX}
              y1={beam.eyeY}
              x2={beam.targetCx}
              y2={beam.targetCy}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="rgba(165, 243, 252, 0.42)" />
              <stop offset="55%" stopColor="rgba(217, 93, 57, 0.16)" />
              <stop offset="100%" stopColor="rgba(255, 255, 255, 0.04)" />
            </linearGradient>
          )}
        </defs>

        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={isLast ? "rgba(12, 11, 10, 0.40)" : "rgba(12, 11, 10, 0.82)"}
          mask="url(#nexus-guided-tour-mask)"
        />

        {beam && (
          <polygon
            points={`${beam.eyeX},${beam.eyeY} ${beam.p1x},${beam.p1y} ${beam.p2x},${beam.p2y}`}
            fill="url(#nexus-eye-beam-grad)"
          />
        )}

        {cutout && (
          <rect
            x={cutout.x}
            y={cutout.y}
            width={cutout.width}
            height={cutout.height}
            rx="14"
            ry="14"
            fill="none"
            stroke="rgba(56, 189, 248, 0.85)"
            strokeWidth="2"
          />
        )}
      </svg>

      {/* Transparent Click-Interceptor Shield over Illuminated Cutout */}
      {cutout && (
        <div
          aria-hidden="true"
          onClick={triggerBlockedNotice}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            left: cutout.x,
            top: cutout.y,
            width: cutout.width,
            height: cutout.height,
          }}
          className="fixed z-[80] rounded-[14px] pointer-events-auto cursor-not-allowed"
        />
      )}

      {/* Compact Floating Target Tag next to Highlighted Element */}
      {targetRect && step.tagLabel && floatingTagPos && (
        <div
          style={{ left: floatingTagPos.left, top: floatingTagPos.top }}
          className="fixed z-[92] pointer-events-none bg-white text-[#1C1917] shadow-lg border border-[#E6E2DA] rounded-lg px-2.5 py-1 text-xs font-semibold flex items-center gap-1.5"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#D95D39] shrink-0" />
          <span>{step.tagLabel}</span>
        </div>
      )}

      {/* Top-Right Persistent Skip Tutorial Pill */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          finishTour(false);
        }}
        className="fixed top-4 right-5 z-[95] pointer-events-auto bg-white/95 hover:bg-white text-[#1C1917] border border-[#E6E2DA] shadow-lg rounded-full px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition-[transform,background-color] duration-150 ease-out"
      >
        <X size={13} />
        <span>Skip Tutorial</span>
      </button>

      {/* Polished Stationary Bottom Control Dock */}
      <div
        role="dialog"
        aria-label="Guided Onboarding Tutorial Controls"
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[95] pointer-events-auto max-w-xl w-[92vw] bg-[#1C1917]/95 backdrop-blur-xl text-[#FAF9F6] border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.6)] rounded-2xl px-5 py-3.5 space-y-2.5"
      >
        {/* Top Row: Step Badge + Segmented 5-Bar Progress + Step Title */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D95D39]/20 border border-[#D95D39]/40 text-[#FF8A65] font-mono text-[10px] font-bold tracking-wider uppercase shrink-0">
              <Sparkles size={10} />
              <span>
                STEP {stepIndex + 1} OF {TOUR_STEPS.length}
              </span>
            </span>
            <h3 className="text-sm font-bold text-[#FAF9F6] truncate">
              {step.title}
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-[width,background-color] duration-150 ease-out ${
                  idx === stepIndex
                    ? "w-6 bg-[#D95D39]"
                    : idx < stepIndex
                      ? "w-3.5 bg-white/75"
                      : "w-3.5 bg-white/20"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Middle Row: Crisp 1-2 Sentence Explanation */}
        <p className="text-[#E7E5E4] text-xs leading-relaxed">
          {step.description}
        </p>

        {/* Bottom Row: Lock Hint / Notice + Stationary Back & Next Controls */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="min-w-0 flex-1">
            {lockNotice ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#D95D39]/20 border border-[#D95D39]/40 text-[#FFAB91] text-[11px] font-medium">
                <Lock size={11} className="shrink-0" />
                <span className="truncate">
                  Finish or skip the tour first to click workspace controls.
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#A8A29E]">
                <Lock size={11} className="shrink-0 opacity-75" />
                <span className="truncate">
                  Interactive sandbox • Controls locked during tour
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 disabled:pointer-events-none text-xs font-semibold text-[#FAF9F6] cursor-pointer active:scale-[0.97] transition-[transform,background-color,opacity] duration-150 ease-out"
            >
              <ArrowLeft size={13} />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  finishTour(true);
                } else {
                  setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-xs font-semibold text-white shadow-sm cursor-pointer active:scale-[0.97] transition-[transform,background-color] duration-150 ease-out"
            >
              <span>{isLast ? "Start Exploring" : "Next"}</span>
              {!isLast && <ArrowRight size={13} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
