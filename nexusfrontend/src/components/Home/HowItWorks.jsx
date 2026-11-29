"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  FileText,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Lock,
  Layers,
  Search,
  Check,
} from "lucide-react";

const CHAPTERS = [
  {
    step: "01",
    title: "Upload any document",
    desc: "Drop in 400-page textbooks, lecture decks, or dense research papers. Your files stay private and ready in seconds.",
  },
  {
    step: "02",
    title: "Every page is indexed",
    desc: "Static pages are automatically segmented into searchable passages mapped to their exact page numbers—no manual tagging.",
  },
  {
    step: "03",
    title: "Ask in plain English",
    desc: "Ask complex questions, summarize chapters, or cross-reference multiple documents simultaneously just like speaking with a tutor.",
  },
  {
    step: "04",
    title: "Verify every citation",
    desc: "Every claim links directly to its exact source paragraph—or strictly declines if the answer isn't grounded in your files.",
  },
];

export default function HowItWorks() {
  const sectionRef = useRef(null);
  const userInteractedRef = useRef(false);
  const interactionTimerRef = useRef(null);

  const [activeStep, setActiveStep] = useState(0);
  const [isDark, setIsDark] = useState(false);

  // Scroll listener for dark-room shift and smooth chapter progression
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!sectionRef.current) return;

      const rect = sectionRef.current.getBoundingClientRect();
      const viewportH = window.innerHeight;

      // 1. Dark-room ambient background shift
      const entryProgress = Math.min(
        1,
        Math.max(0, (viewportH - rect.top) / (viewportH * 0.6))
      );
      const exitProgress = Math.min(
        1,
        Math.max(0, rect.bottom / (viewportH * 0.6))
      );
      const darkFactor = Math.min(entryProgress, exitProgress);

      const bgR = Math.round(249 + (13 - 249) * darkFactor);
      const bgG = Math.round(249 + (13 - 249) * darkFactor);
      const bgB = Math.round(248 + (15 - 248) * darkFactor);

      document.documentElement.style.setProperty(
        "--home-bg",
        `rgb(${bgR}, ${bgG}, ${bgB})`
      );

      const shouldBeStoryDark = darkFactor > 0.35;
      setIsDark(shouldBeStoryDark);

      if (document.body.dataset.storyDark !== String(shouldBeStoryDark)) {
        document.body.dataset.storyDark = String(shouldBeStoryDark);
        window.dispatchEvent(new Event("storyDarkChange"));
      }

      // 2. Auto-advance activeStep as user scrolls through the section (unless user clicked manually recently)
      if (!userInteractedRef.current && rect.height > 0) {
        const scrollOffset = viewportH * 0.55 - rect.top;
        const scrollRatio = Math.min(1, Math.max(0, scrollOffset / rect.height));
        const calculatedStep = Math.min(3, Math.max(0, Math.floor(scrollRatio * 4)));
        setActiveStep(calculatedStep);
      }

      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(handleScroll);
      }
    };

    if (typeof window !== "undefined" && window.lenis) {
      window.lenis.on("scroll", onScroll);
    }
    window.addEventListener("scroll", onScroll, { passive: true });

    onScroll();

    return () => {
      if (typeof window !== "undefined" && window.lenis) {
        window.lenis.off("scroll", onScroll);
      }
      window.removeEventListener("scroll", onScroll);
      if (interactionTimerRef.current) clearTimeout(interactionTimerRef.current);

      if (typeof document !== "undefined") {
        document.documentElement.style.removeProperty("--home-bg");
        document.body.style.removeProperty("--home-bg");
        document.body.dataset.storyDark = "false";
        window.dispatchEvent(new Event("storyDarkChange"));
      }
    };
  }, []);

  const handleStepClick = (idx) => {
    userInteractedRef.current = true;
    setActiveStep(idx);
    if (interactionTimerRef.current) clearTimeout(interactionTimerRef.current);
    interactionTimerRef.current = setTimeout(() => {
      userInteractedRef.current = false;
    }, 3000);
  };

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      className="relative w-full py-24 sm:py-32 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto font-sans select-none bg-transparent"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-12 lg:gap-16">
        {/* LEFT COLUMN: 4 Interactive Chapters */}
        <div className="lg:col-span-6 space-y-8">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-semibold uppercase tracking-widest text-[#E07A57] bg-[#E07A57]/10 border border-[#E07A57]/20 mb-3">
              <Sparkles size={12} />
              <span>HOW IT WORKS</span>
            </div>
            <h2
              className={`text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] leading-[1.1] transition-colors duration-300 ${
                isDark ? "text-white" : "text-text-primary"
              }`}
            >
              Four quiet steps from raw PDF to{" "}
              <span className="font-serif italic font-normal text-[#E07A57]">
                verified answer.
              </span>
            </h2>
          </div>

          {/* 4 Interactive Chapters List */}
          <div
            className={`divide-y transition-colors duration-300 ${
              isDark ? "divide-white/10" : "divide-border-subtle"
            }`}
          >
            {CHAPTERS.map((item, idx) => {
              const isActive = activeStep === idx;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => handleStepClick(idx)}
                  className="w-full text-left py-4 sm:py-5 group cursor-pointer transition-all duration-300 focus:outline-none"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <span
                        className={`font-mono text-xs sm:text-sm font-bold tracking-wider px-2.5 py-1 rounded-md transition-all duration-200 ${
                          isActive
                            ? "bg-[#E07A57] text-white shadow-sm"
                            : isDark
                            ? "bg-white/5 text-zinc-400 group-hover:text-zinc-200"
                            : "bg-surface-elevated text-text-muted group-hover:text-text-primary border border-border-subtle"
                        }`}
                      >
                        {item.step}
                      </span>
                      <h3
                        className={`text-lg sm:text-xl font-semibold transition-colors duration-200 ${
                          isActive
                            ? isDark
                              ? "text-white"
                              : "text-text-primary"
                            : isDark
                            ? "text-zinc-400 group-hover:text-zinc-200"
                            : "text-text-secondary group-hover:text-text-primary"
                        }`}
                      >
                        {item.title}
                      </h3>
                    </div>

                    {isActive && (
                      <span className="w-2 h-2 rounded-full bg-[#E07A57] animate-pulse shrink-0" />
                    )}
                  </div>

                  {/* Expandable active description */}
                  <div
                    className={`overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive
                        ? "max-h-28 opacity-100 mt-2.5"
                        : "max-h-0 opacity-0 mt-0"
                    }`}
                  >
                    <p
                      className={`text-sm sm:text-base leading-relaxed pl-10 sm:pl-11 transition-colors duration-200 ${
                        isDark ? "text-zinc-300" : "text-text-secondary"
                      }`}
                    >
                      {item.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div
            className={`pt-2 flex items-center gap-3 text-xs font-mono transition-colors duration-300 ${
              isDark ? "text-zinc-400" : "text-text-muted"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#E07A57]" />
            <span>Click any step or scroll to explore</span>
          </div>
        </div>

        {/* RIGHT COLUMN: Morphing Architectural Geometry Card (DeepBook style) */}
        <div className="lg:col-span-6 flex items-center justify-center">
          <div
            style={{
              transform:
                activeStep === 0
                  ? "rotate(-3deg)"
                  : "rotate(0deg)",
              borderRadius:
                activeStep === 2
                  ? "44px"
                  : "20px",
              borderColor:
                activeStep === 3
                  ? "#E07A57"
                  : activeStep === 2
                  ? "rgba(224, 122, 87, 0.6)"
                  : "rgba(255, 255, 255, 0.15)",
              boxShadow:
                activeStep === 3
                  ? "0 0 50px rgba(224, 122, 87, 0.25)"
                  : "0 20px 40px rgba(0, 0, 0, 0.4)",
            }}
            className="w-full max-w-[420px] aspect-square bg-[#161618] p-7 sm:p-8 flex flex-col justify-between transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] border"
          >
            {/* STAGE 01: Raw Document Slab */}
            {activeStep === 0 && (
              <div className="h-full flex flex-col justify-between animate-in fade-in duration-300">
                <div className="flex items-center justify-between pb-3 border-b border-white/10 text-xs font-mono text-zinc-400">
                  <div className="flex items-center gap-2 text-zinc-200 font-medium">
                    <FileText size={15} className="text-[#E07A57]" />
                    <span>Research_Paper.pdf</span>
                  </div>
                  <span className="text-zinc-400 text-[11px]">240 pages</span>
                </div>

                <div className="space-y-3 py-3">
                  <div className="h-2 w-3/4 rounded-full bg-white/20" />
                  <div className="h-2 w-full rounded-full bg-white/10" />
                  <div className="h-2 w-5/6 rounded-full bg-white/10" />
                  <div className="h-2 w-4/5 rounded-full bg-white/10" />
                  <div className="h-2 w-2/3 rounded-full bg-white/10" />
                  <div className="h-2 w-11/12 rounded-full bg-white/10" />
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <Lock size={11} />
                    AES-256 Encrypted
                  </span>
                  <span>Ready for Ingest</span>
                </div>
              </div>
            )}

            {/* STAGE 02: Segmented Page Lattice */}
            {activeStep === 1 && (
              <div className="h-full flex flex-col justify-between animate-in fade-in duration-300">
                <div className="flex items-center justify-between pb-2 border-b border-white/10 text-xs font-mono">
                  <span className="text-[#E07A57] font-semibold flex items-center gap-1.5">
                    <Layers size={13} />
                    Segmented Lattice
                  </span>
                  <span className="text-zinc-400 text-[11px]">4 Vector Bands</span>
                </div>

                <div className="space-y-2 py-1">
                  <div className="p-2.5 rounded-xl bg-[#202023] border border-white/10 flex items-center justify-between text-xs">
                    <span className="text-zinc-200 font-medium">Introduction & Architecture</span>
                    <span className="font-mono text-[#E07A57] font-semibold text-[11px]">Page 12</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#202023] border border-[#E07A57]/50 flex items-center justify-between text-xs shadow-xs">
                    <span className="text-zinc-100 font-medium">Attention Scaling Variance</span>
                    <span className="font-mono text-[#E07A57] font-bold text-[11px]">Page 14</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#202023] border border-white/10 flex items-center justify-between text-xs">
                    <span className="text-zinc-200 font-medium">Linear Projection Bounds</span>
                    <span className="font-mono text-[#E07A57] font-semibold text-[11px]">Page 19</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#202023] border border-white/10 flex items-center justify-between text-xs">
                    <span className="text-zinc-200 font-medium">Loss Benchmarks</span>
                    <span className="font-mono text-[#E07A57] font-semibold text-[11px]">Page 27</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span className="flex items-center gap-1 text-emerald-400">
                    <Check size={11} /> 100% Page Anchored
                  </span>
                  <span>Zero Manual Tagging</span>
                </div>
              </div>
            )}

            {/* STAGE 03: Focused Query Prism */}
            {activeStep === 2 && (
              <div className="h-full flex flex-col justify-between animate-in fade-in duration-300">
                <div className="flex items-center justify-between pb-2 border-b border-white/10 text-xs font-mono text-zinc-400">
                  <span className="flex items-center gap-1.5 text-zinc-200">
                    <Search size={13} className="text-[#E07A57]" />
                    Prism Query Lens
                  </span>
                  <span className="text-[#E07A57] font-semibold text-[11px]">Focused</span>
                </div>

                <div className="space-y-3">
                  <div className="rounded-xl px-3.5 py-2.5 bg-[#202023] border border-white/10 text-zinc-200 text-xs font-medium">
                    &ldquo;Compare attention scaling variance&rdquo;
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#E07A57]/15 border border-[#E07A57]/40 space-y-1.5 shadow-sm">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[#E07A57] font-bold">Page 14 • Focal Match</span>
                      <span className="text-emerald-400 font-semibold">99.4% Match</span>
                    </div>
                    <p className="text-xs text-zinc-200 leading-snug">
                      &ldquo;Multi-head projection achieves variance stability across dense benchmarks.&rdquo;
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>239 pages filtered</span>
                  <span className="text-[#E07A57]">1 Focal Passage</span>
                </div>
              </div>
            )}

            {/* STAGE 04: Locked Citation Card */}
            {activeStep === 3 && (
              <div className="h-full flex flex-col justify-between animate-in fade-in duration-300">
                <div className="flex items-center justify-between pb-3 border-b border-white/10 text-xs font-mono">
                  <span className="flex items-center gap-1.5 text-zinc-200 font-semibold">
                    <Sparkles size={13} className="text-[#E07A57]" />
                    Grounded Synthesis
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-semibold">
                    <ShieldCheck size={12} />
                    Zero Hallucination
                  </span>
                </div>

                <div className="space-y-3">
                  <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed">
                    Attention variance remains bounded under orthogonal projection{" "}
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E07A57]/20 border border-[#E07A57]/50 text-[#E07A57] font-mono text-[11px] font-bold">
                      <CheckCircle2 size={11} />
                      [1] Page 14 • Verified
                    </span>
                    .
                  </p>

                  <div className="p-3 rounded-xl bg-[#202023] border border-white/10 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[10px] text-[#E07A57] font-semibold uppercase">
                      <span>Exact Document Excerpt</span>
                      <span>Page 14, § 3.2</span>
                    </div>
                    <p className="text-[11.5px] text-zinc-400 italic">
                      &ldquo;...projection maintains variance stability across multi-head subspaces...&rdquo;
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span className="text-emerald-400 font-medium">100% Deterministic Grounding</span>
                  <span>Strict Truth</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
