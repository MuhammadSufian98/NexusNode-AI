"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  FileText,
  ShieldCheck,
  Check,
  CornerDownRight,
} from "lucide-react";
import Marquee from "react-fast-marquee";

const TECH_PARTNERS = [
  {
    name: "Google Gemini",
    role: "Multimodal Core",
    logoSrc: "/Home/HeroSection/gemini.png",
  },
  {
    name: "OpenAI",
    role: "Embedding Model",
    logoSrc: "/Home/HeroSection/OpenAI.png",
  },
  {
    name: "MongoDB Atlas",
    role: "Vector Search",
    logoSrc: "/Home/HeroSection/MongoDB_ForestGreen.png",
  },
  {
    name: "Groq",
    role: "LPU Inference",
    logoSrc: "/Home/HeroSection/groq.png",
  },
  {
    name: "LangChain",
    role: "Agent Runtime",
    logoSrc: "/Home/HeroSection/LangChain_Logo_1.png",
  },
  {
    name: "Anthropic",
    role: "Reasoning Engine",
    logoSrc: "/Home/HeroSection/claude.png",
  },
];

const SCENARIOS = [
  {
    id: "research",
    tabLabel: "Research Paper",
    filename: "Attention_Is_All_You_Need.pdf",
    pageLabel: "Page 4 of 15",
    sectionTitle: "3.2 Attention — Scaled Dot-Product Attention",
    question:
      "How does scaled dot-product attention compute output vectors, and why is the scaling factor 1/√d_k necessary?",
    answerLead:
      "We compute attention on query matrix Q, packed key matrix K, and value matrix V. The dot products of Q with K are scaled by 1/√d_k to prevent the softmax function from pushing into regions with vanishingly small gradients",
    citationPill: "[1] p. 4 • 0.941",
    formula: "Attention(Q, K, V) = softmax( (Q Kᵀ) / √d_k ) V",
    telemetryMatch: "Cosine Match: 0.941",
    telemetryHint: "Click [1] to highlight PDF passage",
    isGuard: false,
    pdfCitedTitle: "3.2.1 Scaled Dot-Product Attention",
    pdfCitedBody:
      "We suspect that for large values of d_k, the dot products grow large in magnitude, pushing the softmax function into regions that have extremely small gradients. To counteract this effect, we scale the dot products by 1/√d_k.",
    pdfContextBefore:
      "The two most commonly used attention functions are additive attention and dot-product (multiplicative) attention. Dot-product attention is identical to our algorithm, except for the scaling factor.",
    pdfContextAfter:
      "While for small values of d_k the two mechanisms perform similarly, dot product attention is much faster and more space-efficient in practice, since it can be implemented using highly optimized matrix multiplication code.",
  },
  {
    id: "lecture",
    tabLabel: "CS Lecture Notes",
    filename: "Operating_Systems_Lecture_06.pdf",
    pageLabel: "Page 42 of 88",
    sectionTitle: "Module 3: Virtual Memory & Address Translation",
    question:
      "What is the Effective Memory Access Time (EMAT) if TLB access takes 12ns, main memory takes 100ns, and TLB hit ratio is 95%?",
    answerLead:
      "For a paging architecture with a Translation Lookaside Buffer (TLB), Effective Memory Access Time (EMAT) weights the fast TLB hit path against the miss penalty. With a 95% hit ratio, 95% of accesses require only 12ns TLB lookup overhead",
    citationPill: "[1] p. 42 • 0.952",
    formula: "EMAT = 0.95 × 12ns + 0.05 × 112ns = 17.0ns",
    telemetryMatch: "Cosine Match: 0.952",
    telemetryHint: "Click [1] to highlight PDF passage",
    isGuard: false,
    pdfCitedTitle: "Effective Memory Access Time (EMAT)",
    pdfCitedBody:
      "Given TLB search time t = 12ns, memory cycle m = 100ns, and hit ratio α = 0.95: EMAT = α × t + (1 - α) × (t + m). When hit, page translation is resolved entirely inside the TLB cache without an extra main memory traversal.",
    pdfContextBefore:
      "Address translation via multi-level page tables introduces significant latency overhead: every logical reference requires multiple memory accesses before the physical byte can be fetched.",
    pdfContextAfter:
      "Modern MMUs utilize an associative, high-speed hardware cache called the Translation Lookaside Buffer (TLB) to cache recent virtual-to-physical frame mappings.",
  },
  {
    id: "guard",
    tabLabel: "Strict Refusal Guard",
    filename: "Annual_Risk_Report_2026.pdf",
    pageLabel: "Page 19 of 64",
    sectionTitle: "Section 4.1: Capital Adequacy & Balance Sheet Exposures",
    question:
      "What was the Q4 European cryptocurrency revenue reported in the risk disclosures?",
    answerLead:
      "I cannot find sufficient evidence in Annual_Risk_Report_2026.pdf to answer this question. The audited disclosures only report Tier-1 sovereign debt and corporate credit exposures. No digital asset, tokenized fund, or cryptocurrency revenues were recorded or audited.",
    citationPill: "Strict Mode • Fabrication Blocked",
    formula: null,
    telemetryMatch: "No Matching Evidence (Cosine < 0.28)",
    telemetryHint: "Strict Grounding Safeguard Active",
    isGuard: true,
    pdfCitedTitle: "Reported Risk Exposures (Section 4.1)",
    pdfCitedBody:
      "The portfolio maintains strict asset-class restrictions: 68% high-grade sovereign paper, 24% AAA supranational bonds, and 8% secured repurchase facilities. Unregulated digital assets, cryptocurrencies, and synthetic tokens remain strictly prohibited.",
    pdfContextBefore:
      "Market Risk Management Policy mandates that all audited instruments conform to Basel III liquidity coverage ratios and eligible collateral definitions.",
    pdfContextAfter:
      "Stress testing across extreme volatility scenarios confirms capital adequacy ratio of 18.4%, well above regulatory minimum thresholds.",
  },
];

export default function InteractiveDemoSection() {
  const [activeScenarioIdx, setActiveScenarioIdx] = useState(0);
  const [isPulseActive, setIsPulseActive] = useState(false);

  const activeScenario = SCENARIOS[activeScenarioIdx];

  const triggerPulse = () => {
    setIsPulseActive(true);
    setTimeout(() => {
      setIsPulseActive(false);
    }, 1200);
  };

  return (
    <section
      id="live-demo"
      className="relative w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20 select-none transition-colors duration-200"
    >
      {/* SECTION HEADER */}
      <div className="text-center mb-6 sm:mb-8">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text-primary">
          See Grounded RAG in Action
        </h2>
        <p className="mt-2 text-sm text-text-secondary max-w-md mx-auto">
          Click scenario tabs to inspect real synthesis. Click citation pills to
          trace claims back to exact PDF coordinates.
        </p>
      </div>

      {/* OUTER APP FRAME (Peeks cleanly above the fold) */}
      <div className="rounded-2xl bg-surface border border-border-subtle shadow-[0_24px_70px_-15px_rgba(0,0,0,0.10)] dark:shadow-[0_28px_80px_-15px_rgba(0,0,0,0.55)] overflow-hidden transition-all">
        {/* TOP WINDOW CHROME BAR */}
        <div className="px-4 py-3 border-b border-border-subtle bg-surface-elevated/70 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Window Dots + Active Document Indicator */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-border-subtle" />
              <span className="w-2.5 h-2.5 rounded-full bg-border-subtle" />
              <span className="w-2.5 h-2.5 rounded-full bg-border-subtle" />
            </div>

            <div className="h-4 w-[1px] bg-border-subtle" />

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface border border-border-subtle text-xs font-mono text-text-secondary">
              <FileText size={13} className="text-accent shrink-0" />
              <span className="font-semibold truncate max-w-[200px] sm:max-w-xs">
                {activeScenario.filename}
              </span>
            </div>
          </div>

          {/* Right: 3 Scenario Switcher Pills */}
          <div className="bg-canvas p-1 rounded-full border border-border-subtle flex items-center gap-1">
            {SCENARIOS.map((scenario, idx) => {
              const isActive = activeScenarioIdx === idx;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => {
                    setActiveScenarioIdx(idx);
                    setIsPulseActive(false);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                    isActive
                      ? "bg-surface text-text-primary shadow-2xs font-semibold"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {scenario.tabLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* 50/50 SPLIT WORKSPACE BODY */}
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-border-subtle min-h-[380px]">
          {/* LEFT PANE — Grounded AI Chat */}
          <div className="p-5 sm:p-6 flex flex-col justify-between gap-5 bg-surface">
            <div className="space-y-4">
              {/* User Prompt */}
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl px-4 py-2.5 bg-surface-elevated text-xs sm:text-[13px] font-medium text-text-primary leading-relaxed shadow-2xs">
                  {activeScenario.question}
                </div>
              </div>

              {/* Assistant Answer */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
                  <span className="w-2 h-2 rounded-full bg-accent" />
                  <span>NexusNode Grounded Synthesis</span>
                </div>

                <p className="text-xs sm:text-[13.5px] leading-relaxed text-text-primary">
                  {activeScenario.answerLead}
                  {!activeScenario.isGuard && (
                    <>
                      {" "}
                      <button
                        type="button"
                        onClick={triggerPulse}
                        title="Click to pulse exact source passage in PDF"
                        className="inline-flex items-center gap-1 mx-1 px-1.5 py-0.5 rounded bg-accent-soft border border-accent/40 text-accent font-mono text-[11px] font-semibold hover:border-accent active:scale-[0.98] transition-all cursor-pointer shadow-2xs"
                      >
                        <Check size={11} />
                        <span>{activeScenario.citationPill}</span>
                      </button>
                      .
                    </>
                  )}
                </p>

                {/* Formula Callout Block (if present) */}
                {activeScenario.formula && (
                  <div className="p-3 rounded-xl bg-canvas border border-border-subtle font-mono text-xs sm:text-[12.5px] text-text-primary overflow-x-auto flex items-center justify-between gap-2">
                    <span>{activeScenario.formula}</span>
                    <CornerDownRight
                      size={14}
                      className="text-text-muted shrink-0"
                    />
                  </div>
                )}

                {/* Guard Badge for Refusal Scenarios */}
                {activeScenario.isGuard && (
                  <div className="pt-1 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-mono text-xs font-semibold">
                      <ShieldCheck size={14} />
                      <span>{activeScenario.citationPill}</span>
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Telemetry Strip */}
            <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-[11px] font-mono text-text-muted">
              <span
                className={
                  activeScenario.isGuard
                    ? "text-emerald-600 dark:text-emerald-400 font-medium"
                    : "text-text-secondary font-medium"
                }
              >
                {activeScenario.telemetryMatch}
              </span>
              <span className="hidden sm:inline-block">
                {activeScenario.telemetryHint}
              </span>
            </div>
          </div>

          {/* RIGHT PANE — Synchronized PDF Preview */}
          <div className="p-5 sm:p-6 bg-canvas flex flex-col justify-between gap-4 font-sans select-none">
            <div>
              {/* PDF Header Info */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-border-subtle text-[11px] font-mono text-text-muted">
                <span className="truncate max-w-[220px] font-semibold text-text-secondary">
                  {activeScenario.sectionTitle}
                </span>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-surface border border-border-subtle text-[10px] font-medium">
                  {activeScenario.pageLabel}
                </span>
              </div>

              {/* Simulated Document Typography */}
              <div className="space-y-3 text-xs text-text-secondary leading-relaxed">
                <p className="line-clamp-2 opacity-60">
                  {activeScenario.pdfContextBefore}
                </p>

                {/* Cited Paragraph Highlight Block */}
                <div
                  onClick={triggerPulse}
                  className={`p-3.5 rounded-xl border transition-all duration-300 cursor-pointer ${
                    activeScenario.isGuard
                      ? "bg-surface border-border-subtle text-text-muted"
                      : isPulseActive
                        ? "bg-accent-soft border-accent ring-2 ring-accent/50 shadow-md text-text-primary scale-[1.01]"
                        : "bg-accent-soft/50 border-accent/30 hover:border-accent/60 text-text-primary"
                  }`}
                  title="Source passage: Click to pulse grounding"
                >
                  <div className="flex items-center justify-between mb-1.5 font-mono text-[10px] uppercase font-bold tracking-wider">
                    <span
                      className={
                        activeScenario.isGuard ? "text-text-muted" : "text-accent"
                      }
                    >
                      {activeScenario.pdfCitedTitle}
                    </span>
                    {!activeScenario.isGuard && (
                      <span className="text-accent font-semibold">
                        Exact Grounding [1]
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed">
                    {activeScenario.pdfCitedBody}
                  </p>
                </div>

                <p className="line-clamp-2 opacity-60">
                  {activeScenario.pdfContextAfter}
                </p>
              </div>
            </div>

            {/* PDF Document Footer */}
            <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-[10px] font-mono text-text-muted">
              <span>PDF PASSAGE RETRIEVAL • VERIFIED</span>
              <span>SHA-256 MATCHED</span>
            </div>
          </div>
        </div>
      </div>

      {/* TECH PARTNERS MARQUEE STRIP (Placed Cleanly Below the Showcase) */}
      <div className="w-full mt-12 sm:mt-16">
        <div className="pt-4 relative overflow-hidden select-none">
          {/* Edge-to-Edge Fog Masks */}
          <div className="absolute left-0 top-0 bottom-0 w-20 sm:w-44 bg-linear-to-r from-canvas via-canvas/80 to-transparent z-10 pointer-events-none" />
          <div className="absolute right-0 top-0 bottom-0 w-20 sm:w-44 bg-linear-to-l from-canvas via-canvas/80 to-transparent z-10 pointer-events-none" />

          <Marquee
            speed={36}
            pauseOnHover={true}
            autoFill={true}
            gradient={false}
            className="overflow-visible"
          >
            {TECH_PARTNERS.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="group flex items-center gap-3.5 mx-7 sm:mx-10 py-3 cursor-pointer transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-105"
              >
                {/* Partner Logo */}
                <div className="relative w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center shrink-0">
                  <Image
                    src={item.logoSrc}
                    alt={`${item.name} logo`}
                    width={36}
                    height={36}
                    className="w-full h-full object-contain filter grayscale contrast-75 opacity-40 group-hover:filter-none group-hover:opacity-100 transition-all duration-300 ease-out"
                  />
                </div>

                {/* Partner Brand Typography */}
                <span className="text-lg sm:text-xl font-bold tracking-tight text-text-muted group-hover:text-text-primary transition-colors duration-300 whitespace-nowrap">
                  {item.name}
                </span>
              </div>
            ))}
          </Marquee>
        </div>
      </div>
    </section>
  );
}
