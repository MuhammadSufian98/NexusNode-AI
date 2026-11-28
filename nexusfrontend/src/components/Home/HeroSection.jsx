"use client";

import React, { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ShieldCheck,
  Check,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/store/authStore";

export default function HeroSection() {
  const router = useRouter();
  const user = useAuth((state) => state.user);

  // Subtle 3D Pointer-tilt state (clamped to ±3.5deg for natural responsiveness)
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [isPulseActive, setIsPulseActive] = useState(false);
  const containerRef = useRef(null);

  const handlePointerMove = useCallback((e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const normalizedX = (e.clientX - rect.left) / rect.width - 0.5;
    const normalizedY = (e.clientY - rect.top) / rect.height - 0.5;

    // Smooth subtle tilt clamped between -3.5° and +3.5°
    setTilt({
      x: Math.max(-3.5, Math.min(3.5, Math.round(normalizedX * 7 * 10) / 10)),
      y: Math.max(-3.5, Math.min(3.5, Math.round(-normalizedY * 7 * 10) / 10)),
    });
  }, []);

  const handlePointerLeave = useCallback(() => {
    setTilt({ x: 0, y: 0 });
  }, []);

  const triggerCitationPulse = () => {
    setIsPulseActive(true);
    setTimeout(() => {
      setIsPulseActive(false);
    }, 1200);
  };

  return (
    <section className="relative w-full min-h-[calc(100svh-4rem)] lg:h-[calc(100svh-4rem)] lg:min-h-[600px] lg:max-h-[860px] flex items-center bg-canvas text-text-primary overflow-hidden py-8 sm:py-10 lg:py-0 transition-colors duration-200 select-none">
      {/* 1. SUBTLE ARCHITECTURAL BACKGROUND (Zero <canvas> particles) */}
      <div
        className="absolute inset-0 pointer-events-none select-none overflow-hidden opacity-70 dark:opacity-45"
        style={{
          backgroundImage:
            "radial-gradient(var(--color-border-subtle) 1.25px, transparent 1.25px)",
          backgroundSize: "24px 24px",
          maskImage:
            "radial-gradient(ellipse 75% 65% at 65% 45%, #000 20%, transparent 80%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 75% 65% at 65% 45%, #000 20%, transparent 80%)",
        }}
        aria-hidden="true"
      />

      {/* Gentle directional accent glow on the right */}
      <div
        className="absolute top-1/3 right-[5%] w-[420px] h-[420px] rounded-full pointer-events-none blur-3xl opacity-25 dark:opacity-15 transition-opacity duration-300"
        style={{
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--color-accent) 26%, transparent) 0%, transparent 68%)",
        }}
        aria-hidden="true"
      />

      {/* 2. ASYMMETRICAL 2-COLUMN EDITORIAL HERO */}
      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 my-auto grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-8 relative z-10">
        {/* LEFT COLUMN: Clean Display Headings, Subtitle & CTAs */}
        <div className="lg:col-span-6 text-left space-y-5 sm:space-y-6">
          {/* Display Headline (No filler eyebrow badge) */}
          <h1 className="text-4xl sm:text-5xl lg:text-[54px] xl:text-[60px] font-semibold tracking-[-0.03em] text-text-primary leading-[1.08]">
            The document workspace, <br />
            <span className="font-serif italic font-normal text-accent">
              grounded in truth.
            </span>
          </h1>

          {/* Subtitle */}
          <p className="text-sm sm:text-base lg:text-lg text-text-secondary leading-relaxed max-w-lg">
            Ask questions across your PDFs, lecture notes, and research papers.
            Get answers backed by exact page citations with zero hallucination.
          </p>

          {/* CTA Buttons */}
          <div className="pt-1 flex flex-wrap items-center gap-3.5">
            <button
              type="button"
              onClick={() =>
                router.push(user ? "/dashboard?page=overview" : "/auth/register")
              }
              className="h-11 px-6 rounded-full bg-accent text-accent-fg text-sm font-semibold shadow-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
            >
              <span>{user ? "Dashboard" : "Get Started"}</span>
              <ArrowRight size={15} />
            </button>

            <button
              type="button"
              onClick={() => {
                const el =
                  document.getElementById("live-demo") ||
                  document.getElementById("how-it-works") ||
                  document.getElementById("pipeline-overview");
                if (el) {
                  if (typeof window !== "undefined" && window.lenis) {
                    window.lenis.scrollTo(el, { offset: -70, duration: 1.2 });
                  } else {
                    el.scrollIntoView({ behavior: "smooth" });
                  }
                }
              }}
              className="h-11 px-6 rounded-full bg-surface hover:bg-surface-elevated text-text-primary border border-border-subtle text-sm font-medium active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>See how it works →</span>
            </button>
          </div>

          {/* Micro Trust Capabilities Strip */}
          <div className="pt-2.5 border-t border-border-subtle flex flex-wrap items-center gap-y-2 gap-x-5 text-xs text-text-muted">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
              <span>Zero Hallucinations (Strict Mode)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-accent shrink-0" />
              <span>Exact Page & Formula Grounding</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-text-secondary shrink-0" />
              <span>Multimodal RAG Memory</span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: CRYSTAL-CLEAR PDF-TO-ANSWER SPATIAL VISUAL */}
        <div
          ref={containerRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="lg:col-span-6 relative flex items-center justify-center min-h-[420px] sm:min-h-[460px] p-2"
        >
          {/* 3D Perspective Plane Wrapper */}
          <div
            className="relative w-full max-w-[490px] h-[410px] sm:h-[430px] transition-transform duration-200 ease-out will-change-transform"
            style={{
              transform: `perspective(1000px) rotateY(${tilt.x}deg) rotateX(${tilt.y}deg)`,
            }}
          >
            {/* Ambient Back Glow for Layered Depth */}
            <div className="absolute inset-8 rounded-3xl bg-accent-soft/20 blur-2xl -z-10 pointer-events-none" />

            {/* CARD 1: BACK-RIGHT REAL PDF DOCUMENT PAGE (Tilted -2.5deg) */}
            <div
              className={`absolute top-1 sm:top-2 right-1 sm:right-3 w-[290px] sm:w-[335px] rounded-2xl bg-surface/95 border border-border-subtle p-4 sm:p-5 shadow-xl backdrop-blur-xs transition-all duration-300 -rotate-2.5 hover:rotate-0 z-10 ${
                isPulseActive ? "border-accent ring-1 ring-accent/40 shadow-2xl" : ""
              }`}
            >
              {/* PDF File Bar */}
              <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-border-subtle text-[11px] font-mono text-text-muted">
                <div className="flex items-center gap-1.5 text-text-secondary min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-red-500/10 text-red-500 dark:text-red-400 font-bold text-[10px] uppercase">
                    PDF
                  </span>
                  <span className="font-semibold truncate max-w-[170px] sm:max-w-[190px]">
                    Software_Engineering_Notes.pdf
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-surface-elevated text-[10px] font-medium border border-border-subtle shrink-0">
                  Page 14
                </span>
              </div>

              {/* Document Paragraph */}
              <div className="space-y-2 text-xs text-text-secondary leading-relaxed">
                <div className="text-[11.5px] font-semibold text-text-primary tracking-tight">
                  4.2 Database Indexing & Query Speed
                </div>
                <p className="text-[11px] text-text-muted leading-normal line-clamp-2">
                  Adding a B-Tree index on frequently queried columns reduces lookup time from
                  a full table scan O(n) down to logarithmic time O(log n), though each index adds slight write overhead during inserts.
                </p>

                {/* Highlighted Passage Box */}
                <div
                  onClick={triggerCitationPulse}
                  className={`p-2.5 rounded-xl border transition-all duration-300 cursor-pointer relative ${
                    isPulseActive
                      ? "bg-accent-soft border-accent ring-2 ring-accent/50 text-text-primary scale-[1.01]"
                      : "bg-accent-soft/60 border-accent/40 hover:border-accent text-text-primary"
                  }`}
                  title="Source passage: Click to pulse citation connection"
                >
                  <div className="flex items-center justify-between font-mono text-[9.5px] uppercase font-bold tracking-wider text-accent mb-1">
                    <span>Source • Page 14</span>
                    <span className="text-[9px] font-medium opacity-80">
                      Anchor [1]
                    </span>
                  </div>
                  <p className="text-[11.5px] leading-snug font-medium text-text-primary">
                    &ldquo;...reduces lookup time from a full table scan O(n) down to logarithmic time O(log n)...&rdquo;
                  </p>

                  {/* Pulsing Connector Source Dot */}
                  <span className="absolute -bottom-1 left-8 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-surface animate-ping" />
                  <span className="absolute -bottom-1 left-8 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-surface" />
                </div>
              </div>

              {/* Document Section Footer */}
              <div className="mt-2.5 pt-2 border-t border-border-subtle flex items-center justify-between text-[10px] font-mono text-text-muted">
                <span>SECTION 4.2</span>
                <span className="text-accent font-medium">INDEX SPECIFICATION</span>
              </div>
            </div>

            {/* LIVE SVG CONNECTING POINTER LINE */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none z-15 overflow-visible"
              viewBox="0 0 490 430"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <defs>
                <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
                <linearGradient
                  id="beamGradient"
                  x1="235"
                  y1="195"
                  x2="290"
                  y2="255"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.75" />
                </linearGradient>
              </defs>

              {/* Smooth Curved Bezier Connecting Line */}
              <path
                d="M 235 195 C 235 235, 275 220, 290 255"
                stroke="url(#beamGradient)"
                strokeWidth={isPulseActive ? "2.5" : "1.75"}
                strokeDasharray={isPulseActive ? "none" : "4 3"}
                filter="url(#glow)"
                className="transition-all duration-300"
              />

              {/* Destination Indicator Ring */}
              <circle
                cx="290"
                cy="255"
                r={isPulseActive ? "5" : "3.5"}
                fill="var(--color-accent)"
                className="transition-all duration-300"
              />
              <circle
                cx="290"
                cy="255"
                r={isPulseActive ? "9" : "6"}
                stroke="var(--color-accent)"
                strokeWidth="1.25"
                strokeOpacity={isPulseActive ? "0.9" : "0.5"}
                className="animate-pulse"
              />
            </svg>

            {/* CARD 2: FRONT-LEFT OVERLAPPING USER QUESTION + AI ANSWER (Tilted +2deg) */}
            <div
              className={`absolute bottom-1 sm:bottom-2 left-1 sm:left-3 w-[290px] sm:w-[335px] rounded-2xl bg-surface-elevated/95 border border-border-subtle p-4 sm:p-5 shadow-2xl backdrop-blur-xs transition-all duration-300 rotate-2 hover:rotate-0 z-20 ${
                isPulseActive ? "border-accent ring-1 ring-accent/40 shadow-2xl" : ""
              }`}
            >
              {/* User Question Pill */}
              <div className="bg-surface border border-border-subtle rounded-xl px-3 py-2 text-xs font-medium text-text-secondary mb-3 flex items-start gap-1.5 shadow-2xs">
                <span className="font-semibold text-text-primary shrink-0">You:</span>
                <span className="italic text-text-primary">
                  &ldquo;How does a B-Tree index improve lookup speed?&rdquo;
                </span>
              </div>

              {/* AI Grounded Answer */}
              <div className="space-y-1.5 mb-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                  <span>NexusNode Verified Answer</span>
                </div>
                <p className="text-xs sm:text-[13px] leading-relaxed text-text-primary">
                  A B-Tree index speeds up lookups by replacing a full table scan{" "}
                  <strong className="font-semibold text-text-primary">O(n)</strong> with a
                  logarithmic search{" "}
                  <strong className="font-semibold text-text-primary">O(log n)</strong>, at the
                  cost of minor overhead during writes.{" "}
                  <button
                    type="button"
                    onClick={triggerCitationPulse}
                    className="inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded bg-accent-soft border border-accent/40 text-accent font-mono text-[11px] font-semibold hover:border-accent active:scale-[0.98] transition-all cursor-pointer shadow-2xs"
                    title="Click to pulse grounding link"
                  >
                    <Check size={11} />
                    <span>[1] Page 14</span>
                  </button>
                </p>
              </div>

              {/* Bottom Footer Strip */}
              <div className="pt-2.5 border-t border-border-subtle flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                  <ShieldCheck size={14} />
                  <span>Verified from Page 14</span>
                </div>
                <span className="text-[10.5px] font-mono text-text-muted">Zero Hallucination</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
