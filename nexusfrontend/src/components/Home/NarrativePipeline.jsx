"use client";

import React, { useRef, useState } from "react";
import { motion, useScroll, useTransform, useSpring } from "framer-motion";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Terminal as TerminalIcon,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/store/authStore";

export default function NarrativePipeline() {
  const router = useRouter();
  const user = useAuth((state) => state.user);
  const containerRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 65%", "end 95%"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 70,
    damping: 26,
    restDelta: 0.005,
  });

  // Hoisted transforms to prevent runtime hook recreation
  const path1Length = useTransform(smoothProgress, [0.0, 0.2], [0, 1]);
  const path2Length = useTransform(smoothProgress, [0.2, 0.42], [0, 1]);
  const path3Length = useTransform(smoothProgress, [0.42, 0.68], [0, 1]);
  const path4Length = useTransform(smoothProgress, [0.65, 0.88], [0, 1]);

  const label1Progress = useTransform(smoothProgress, [0.02, 0.1], [0.25, 1]);
  const sec1Progress = useTransform(smoothProgress, [0.04, 0.16], [0.35, 1]);

  const label2Progress = useTransform(smoothProgress, [0.22, 0.32], [0.25, 1]);
  const sec2Progress = useTransform(smoothProgress, [0.25, 0.4], [0.35, 1]);

  const label3Progress = useTransform(smoothProgress, [0.48, 0.58], [0.25, 1]);
  const sec3Progress = useTransform(smoothProgress, [0.5, 0.66], [0.35, 1]);

  const label4Progress = useTransform(smoothProgress, [0.68, 0.78], [0.25, 1]);
  const sec4Progress = useTransform(smoothProgress, [0.7, 0.84], [0.35, 1]);

  const ctaProgress = useTransform(smoothProgress, [0.85, 0.96], [0.35, 1]);

  const [activeCardTab, setActiveCardTab] = useState("front");

  return (
    <section
      id="how-it-works"
      ref={containerRef}
      className="relative z-20 w-full py-20 sm:py-24 bg-[var(--color-canvas)] text-[var(--color-text-primary)] transition-colors duration-200 overflow-hidden font-sans"
    >
      <div id="pipeline-overview" className="max-w-4xl mx-auto px-4 sm:px-6 text-center mb-16 lg:mb-24">
        <h2 className="text-4xl sm:text-6xl font-medium tracking-tight text-[var(--color-text-primary)] leading-[1.08]">
          From Raw Scanned Chaos to <br />
          <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)]">
            Verified, 1:1 Active Mastery.
          </span>
        </h2>
        <p className="mt-6 text-base sm:text-lg text-[var(--color-text-secondary)] max-w-2xl mx-auto leading-relaxed">
          Follow the continuous trajectory as NexusNode AI reads multimodal
          notes, builds high-dimensional semantic vector maps, and synthesizes
          100% hallucination-free recall assets.
        </p>
      </div>

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="relative w-full rounded-[2.5rem] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-8 sm:p-12 lg:p-16 overflow-hidden shadow-lg">
          <div className="absolute inset-0 pointer-events-none" style={{ contain: "paint" }}>
            <svg
              className="w-full h-full"
              preserveAspectRatio="none"
              viewBox="0 0 1000 500"
              shapeRendering="geometricPrecision"
            >
              <path
                d="M 40 40 L 960 40 Q 980 40 980 60 L 980 440 Q 980 460 960 460 L 40 460"
                fill="none"
                stroke="var(--color-border-subtle)"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <motion.path
                d="M 40 40 L 960 40 Q 980 40 980 60 L 980 440 Q 980 460 960 460 L 40 460"
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth="2.5"
                strokeLinecap="round"
                style={{
                  pathLength: path1Length,
                }}
              />
            </svg>
          </div>

          <div className="relative z-10 flex items-center justify-between mb-10">
            <motion.div
              style={{ opacity: label1Progress }}
              className="inline-flex items-center px-4 py-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] shadow-2xs"
            >
              <span className="font-mono text-xs font-semibold text-[var(--color-accent)] uppercase tracking-wide">
                Ingesting signals
              </span>
            </motion.div>
            <span className="font-mono text-xs text-[var(--color-text-muted)]">
              01 // Input
            </span>
          </div>

          <motion.div
            style={{ opacity: sec1Progress }}
            className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
          >
            <div className="lg:col-span-5 space-y-3">
              <h3 className="text-2xl sm:text-3xl font-medium tracking-tight text-[var(--color-text-primary)]">
                The Natural Intent Prompt
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Query across handwritten lecture scans, mathematical proofs, and
                unsearchable 400-page course packets with zero pre-formatting.
              </p>
              <div className="pt-2 flex gap-4 text-xs font-mono text-[var(--color-text-muted)]">
                <span>Latency: 14ms</span>
                <span>•</span>
                <span>Sources: 2 PDFs</span>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-6 shadow-sm">
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--color-border-subtle)] font-mono text-xs text-[var(--color-text-muted)]">
                  <span>INPUT_BUFFER</span>
                  <span>512-DIM VECTOR</span>
                </div>
                <p className="text-sm text-[var(--color-text-primary)] leading-relaxed font-mono">
                  &quot;Can you extract the derivation of equation 4.2 from the
                  Week 7 scan and verify if it matches page 118?&quot;
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="relative w-full rounded-[2.5rem] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-8 sm:p-12 lg:p-16 overflow-hidden shadow-lg">
          <div className="absolute inset-0 pointer-events-none" style={{ contain: "paint" }}>
            <svg
              className="w-full h-full"
              preserveAspectRatio="none"
              viewBox="0 0 1000 500"
              shapeRendering="geometricPrecision"
            >
              <path
                d="M 960 40 L 40 40 Q 20 40 20 60 L 20 440 Q 20 460 40 460 L 960 460"
                fill="none"
                stroke="var(--color-border-subtle)"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <motion.path
                d="M 960 40 L 40 40 Q 20 40 20 60 L 20 440 Q 20 460 40 460 L 960 460"
                fill="none"
                stroke="var(--color-accent-secondary)"
                strokeWidth="2.5"
                strokeLinecap="round"
                style={{
                  pathLength: path2Length,
                }}
              />
            </svg>
          </div>

          <div className="relative z-10 flex items-center justify-between mb-10">
            <span className="font-mono text-xs text-[var(--color-text-muted)]">
              02 // Coordinates
            </span>
            <motion.div
              style={{ opacity: label2Progress }}
              className="inline-flex items-center px-4 py-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] shadow-2xs"
            >
              <span className="font-mono text-xs font-semibold text-[var(--color-accent-secondary)] uppercase tracking-wide">
                Parsing vectors
              </span>
            </motion.div>
          </div>

          <motion.div
            style={{ opacity: sec2Progress }}
            className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
          >
            <div className="order-2 lg:order-1 lg:col-span-7">
              <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-6 shadow-sm">
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--color-border-subtle)] font-mono text-xs text-[var(--color-text-muted)]">
                  <span>BOUNDING_BOX: [142, 388, 280, 42]</span>
                  <span>COSINE 0.941</span>
                </div>
                <div className="bg-[var(--color-canvas)] border border-[var(--color-border-subtle)] rounded-xl p-4 font-mono text-xs space-y-1.5">
                  <span className="text-[var(--color-text-muted)] text-[10px] uppercase block">
                    Matched Target // WaiteGoos_p118
                  </span>
                  <p className="text-sm font-bold text-[var(--color-text-primary)]">
                    disp = sum((i_j - low_j) * d_j)
                  </p>
                  <p className="text-[var(--color-text-muted)] text-xs">
                    Row-Major Multi-Dimensional Array Offset
                  </p>
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2 lg:col-span-5 space-y-3">
              <h3 className="text-2xl sm:text-3xl font-medium tracking-tight text-[var(--color-text-primary)]">
                Spatial Chunking & Indexing
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Formulas, margin annotations, and diagrams are isolated with
                sub-millimeter 2D bounding boxes and projected into unified
                vector space.
              </p>
              <div className="pt-2 flex gap-4 text-xs font-mono text-[var(--color-text-muted)]">
                <span>Top-K: 4</span>
                <span>•</span>
                <span>Accuracy: 98.4%</span>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="relative w-full rounded-[2.5rem] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-8 sm:p-12 lg:p-16 overflow-hidden shadow-lg">
          <div className="absolute inset-0 pointer-events-none" style={{ contain: "paint" }}>
            <svg
              className="w-full h-full"
              preserveAspectRatio="none"
              viewBox="0 0 1000 500"
              shapeRendering="geometricPrecision"
            >
              <path
                d="M 40 40 L 960 40 Q 980 40 980 60 L 980 440 Q 980 460 960 460 L 40 460"
                fill="none"
                stroke="var(--color-border-subtle)"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <motion.path
                d="M 40 40 L 960 40 Q 980 40 980 60 L 980 440 Q 980 460 960 460 L 40 460"
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth="2.5"
                strokeLinecap="round"
                style={{
                  pathLength: path3Length,
                }}
              />
            </svg>
          </div>

          <div className="relative z-10 flex items-center justify-between mb-10">
            <motion.div
              style={{ opacity: label3Progress }}
              className="inline-flex items-center px-4 py-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] shadow-2xs"
            >
              <span className="font-mono text-xs font-semibold text-[var(--color-accent)] uppercase tracking-wide">
                Grounding proof
              </span>
            </motion.div>
            <span className="font-mono text-xs text-[var(--color-text-muted)]">
              03 // Verification
            </span>
          </div>

          <motion.div
            style={{ opacity: sec3Progress }}
            className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
          >
            <div className="lg:col-span-5 space-y-3">
              <h3 className="text-2xl sm:text-3xl font-medium tracking-tight text-[var(--color-text-primary)]">
                Multi-Agent Proof Verification
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Before delivering answers, reasoning supervisor agents
                cross-examine claims against original textbook proofs to enforce
                strict factual grounding.
              </p>
              <div className="pt-2 flex gap-4 text-xs font-mono text-[var(--color-text-muted)]">
                <span>Hallucination: 0%</span>
                <span>•</span>
                <span>Audit: Strict 1:1</span>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-6 text-[var(--color-text-primary)] shadow-xl">
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--color-border-subtle)] font-mono text-xs text-[var(--color-text-muted)]">
                  <span className="flex items-center gap-2">
                    <TerminalIcon size={13} className="text-[var(--color-accent)]" />
                    AGENT_SYNTHESIZER
                  </span>
                  <span className="text-[var(--color-accent)] font-bold">VERIFIED</span>
                </div>
                <div className="space-y-3 font-mono text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  <p>
                    Equation 4.2 denotes the row-major memory offset bounded by{" "}
                    <code className="text-[var(--color-accent)] font-bold">
                      disp = sum((i_j - low_j) * d_j)
                    </code>
                    .
                  </p>
                  <p className="text-[var(--color-text-muted)]">
                    Cross-referenced against Lecture 7 scans. Coordinate proof
                    Ref 82.a (page 118) matches lower bound parameters.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="relative w-full rounded-[2.5rem] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-8 sm:p-12 lg:p-16 overflow-hidden shadow-lg">
          <div className="absolute inset-0 pointer-events-none" style={{ contain: "paint" }}>
            <svg
              className="w-full h-full"
              preserveAspectRatio="none"
              viewBox="0 0 1000 500"
              shapeRendering="geometricPrecision"
            >
              <path
                d="M 960 40 L 40 40 Q 20 40 20 60 L 20 440 Q 20 460 40 460 L 960 460"
                fill="none"
                stroke="var(--color-border-subtle)"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <motion.path
                d="M 960 40 L 40 40 Q 20 40 20 60 L 20 440 Q 20 460 40 460 L 960 460"
                fill="none"
                stroke="var(--color-accent-secondary)"
                strokeWidth="2.5"
                strokeLinecap="round"
                style={{
                  pathLength: path4Length,
                }}
              />
            </svg>
          </div>

          <div className="relative z-10 flex items-center justify-between mb-10">
            <span className="font-mono text-xs text-[var(--color-text-muted)]">
              04 // Synthesis
            </span>
            <motion.div
              style={{ opacity: label4Progress }}
              className="inline-flex items-center px-4 py-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] shadow-2xs"
            >
              <span className="font-mono text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wide">
                Active recall
              </span>
            </motion.div>
          </div>

          <motion.div
            style={{ opacity: sec4Progress }}
            className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto w-full"
          >
            <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-6 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--color-border-subtle)] font-mono text-xs text-[var(--color-text-muted)]">
                  <span>FLASHCARD #402</span>
                  <span>MASTERY 94%</span>
                </div>
                <p className="text-sm font-mono text-[var(--color-text-primary)] leading-relaxed mb-6">
                  {activeCardTab === "front"
                    ? "What is the general formula for row-major array offset calculation in n-dimensions?"
                    : "disp = sum_{j=1}^n (i_j - low_j) * d_j (Waite & Goos, p. 118)"}
                </p>
              </div>
              <button
                onClick={() =>
                  setActiveCardTab(activeCardTab === "front" ? "back" : "front")
                }
                className="w-full py-2.5 rounded-xl border border-[var(--color-border-subtle)] hover:bg-[var(--color-surface)] text-xs font-mono font-medium text-[var(--color-text-primary)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>
                  {activeCardTab === "front"
                    ? "Reveal formula"
                    : "Show concept"}
                </span>
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-6 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--color-border-subtle)] font-mono text-xs text-[var(--color-text-muted)]">
                  <span>ACTIVE_DRILL</span>
                  <span>COMPILER PREP</span>
                </div>
                <p className="text-sm font-mono text-[var(--color-text-primary)] leading-relaxed mb-4">
                  In a 3D array A[1..5, 1..10, 1..20], what is the multiplier
                  d_2 for row-major mapping?
                </p>
                <div className="space-y-2 font-mono text-xs">
                  <div className="p-2.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border-subtle)] text-[var(--color-text-primary)]">
                    d_2 = 20 (Elements in dim 3)
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-mono text-[var(--color-text-muted)] block pt-4">
                Verified against course syllabus
              </span>
            </div>
          </motion.div>
        </div>

        <motion.div
          style={{ opacity: ctaProgress }}
          className="relative z-10 w-full max-w-4xl mx-auto rounded-3xl p-10 sm:p-16 border border-[var(--color-border-subtle)] bg-[var(--color-surface)] text-center shadow-xl mt-8"
        >
          <div className="max-w-2xl mx-auto space-y-6">
            <h2 className="text-3xl sm:text-5xl font-medium tracking-tight text-[var(--color-text-primary)] leading-tight">
              Turn your buried documents into <br />
              <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)]">
                instant active mastery.
              </span>
            </h2>

            <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed">
              Synthesize hundreds of pages in seconds with verified, page-accurate citations.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                onClick={() => router.push(user ? "/dashboard?page=overview" : "/auth/register")}
                className="w-full sm:w-auto px-7 py-3 rounded-xl bg-accent text-accent-fg hover:opacity-95 font-medium text-sm transition-all flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer shadow-xs"
              >
                <span>{user ? "Dashboard" : "Get Started"}</span>
                <ArrowUpRight size={16} />
              </button>

              <button
                onClick={() => router.push(user ? "/dashboard?page=documents" : "/auth/login")}
                className="w-full sm:w-auto px-7 py-3 rounded-xl text-[var(--color-text-primary)] border border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-elevated)] font-medium text-sm transition-colors active:scale-[0.98] cursor-pointer"
              >
                {user ? "Upload a PDF" : "Login"}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
