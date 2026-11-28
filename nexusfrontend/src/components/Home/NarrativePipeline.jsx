"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  CheckCircle2,
  Check,
  ArrowRight,
  Upload,
  MessageSquare,
  ShieldCheck,
  Send,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/store/authStore";

const STEPS = [
  {
    step: "01",
    title: "Upload Your Documents",
    desc: "Drop in PDFs of any length—from 10-page research papers to 300-page course textbooks. Your files stay private and organized in one workspace.",
    badge: "Document Ingestion",
  },
  {
    step: "02",
    title: "Automatic Page Indexing",
    desc: "Every page, heading, and formula is structured and linked to its exact page number—so you never waste time scrolling or using Ctrl+F.",
    badge: "Semantic Mapping",
  },
  {
    step: "03",
    title: "Ask Questions Naturally",
    desc: "Ask follow-up questions, summarize tough chapters, or compare concepts across multiple PDFs in plain English.",
    badge: "Multi-Doc Synthesis",
  },
  {
    step: "04",
    title: "Verify Every Citation",
    desc: "Click any [1] citation badge to jump straight to the highlighted source paragraph—or get an honest refusal if the answer isn't in your files.",
    badge: "Strict Grounding",
  },
];

export default function NarrativePipeline() {
  const router = useRouter();
  const user = useAuth((state) => state.user);
  const [activeStep, setActiveStep] = useState(0);

  return (
    <section
      id="how-it-works"
      className="relative w-full py-20 sm:py-28 bg-canvas text-text-primary select-none font-sans border-t border-border-subtle transition-colors duration-200"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* SECTION HEADER */}
        <div id="pipeline-overview" className="max-w-3xl mb-12 sm:mb-14">
          <div className="text-xs font-mono font-semibold uppercase tracking-wider text-accent mb-3">
            HOW IT WORKS
          </div>
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-text-primary leading-[1.1]">
            From uploaded PDFs to{" "}
            <span className="font-serif italic font-normal text-accent">
              verified answers.
            </span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-text-secondary leading-relaxed">
            Upload your lecture notes, textbooks, or research papers. NexusNode
            organizes every page and answers your questions with exact source
            citations.
          </p>
        </div>

        {/* 2-COLUMN INTERACTIVE WALKTHROUGH */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* LEFT COLUMN: 4 INTERACTIVE STEP CARDS */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-3.5">
            {STEPS.map((item, idx) => {
              const isActive = activeStep === idx;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={`rounded-2xl p-4 sm:p-5 border text-left transition-all duration-200 cursor-pointer active:scale-[0.99] flex flex-col gap-2 ${
                    isActive
                      ? "bg-surface border-accent/60 shadow-sm"
                      : "bg-transparent hover:bg-surface/60 border-border-subtle"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`font-mono text-xs font-bold px-2 py-0.5 rounded-md transition-colors ${
                          isActive
                            ? "bg-accent text-accent-fg"
                            : "bg-surface-elevated text-text-muted border border-border-subtle"
                        }`}
                      >
                        {item.step}
                      </span>
                      <h3
                        className={`text-base font-semibold transition-colors ${
                          isActive ? "text-text-primary" : "text-text-secondary"
                        }`}
                      >
                        {item.title}
                      </h3>
                    </div>
                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse shrink-0" />
                    )}
                  </div>

                  <p
                    className={`text-xs sm:text-[13px] leading-relaxed transition-opacity duration-200 ${
                      isActive ? "text-text-secondary opacity-100" : "text-text-muted line-clamp-1 opacity-70"
                    }`}
                  >
                    {item.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* RIGHT COLUMN: REALISTIC INTERACTIVE PREVIEW STAGE */}
          <div className="lg:col-span-7">
            <div className="h-full min-h-[420px] rounded-2xl bg-surface border border-border-subtle p-6 sm:p-8 flex flex-col justify-between shadow-xs transition-all">
              {/* Top Window Bar */}
              <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
                <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
                  <span className="font-semibold text-accent">
                    Step {STEPS[activeStep].step}
                  </span>
                  <span className="text-text-muted">•</span>
                  <span>{STEPS[activeStep].badge}</span>
                </div>

                {/* Progress Indicators */}
                <div className="flex items-center gap-1.5">
                  {STEPS.map((_, i) => (
                    <span
                      key={i}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        activeStep === i
                          ? "w-6 bg-accent"
                          : "w-2 bg-border-subtle"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* DYNAMIC INTERACTIVE PREVIEW BODY */}
              <div className="my-auto py-5">
                {activeStep === 0 && (
                  /* STEP 01 PREVIEW: Upload Your Documents */
                  <div className="space-y-4 animate-in fade-in duration-200">
                    {/* Simulated Dropzone */}
                    <div className="rounded-xl border border-dashed border-accent/40 bg-canvas p-5 text-center space-y-2">
                      <div className="w-9 h-9 rounded-full bg-accent-soft mx-auto flex items-center justify-center text-accent">
                        <Upload size={18} />
                      </div>
                      <div className="text-xs font-medium text-text-primary">
                        Drag and drop course materials or papers
                      </div>
                      <p className="text-[11px] text-text-muted">
                        Supports PDF textbooks, research articles, and lecture slide decks
                      </p>
                    </div>

                    {/* Uploaded File List */}
                    <div className="space-y-2 font-mono text-xs">
                      <div className="p-3 rounded-xl bg-surface-elevated border border-border-subtle flex items-center justify-between shadow-2xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText size={15} className="text-accent shrink-0" />
                          <span className="truncate text-text-primary font-medium">
                            Operating_Systems_Book.pdf
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-emerald-600 dark:text-emerald-400 font-semibold text-[11px]">
                          <span>240 pages</span>
                          <CheckCircle2 size={14} />
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-surface-elevated border border-border-subtle flex items-center justify-between shadow-2xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText size={15} className="text-accent shrink-0" />
                          <span className="truncate text-text-primary font-medium">
                            Research_Paper_2026.pdf
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-emerald-600 dark:text-emerald-400 font-semibold text-[11px]">
                          <span>18 pages</span>
                          <CheckCircle2 size={14} />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeStep === 1 && (
                  /* STEP 02 PREVIEW: Automatic Page Indexing */
                  <div className="space-y-3 font-mono text-xs animate-in fade-in duration-200">
                    <div className="flex items-center justify-between pb-2 border-b border-border-subtle text-[11px] text-text-muted">
                      <span>DOCUMENT DECONSTRUCTION</span>
                      <span className="text-accent font-semibold">PAGE 42 OF 240</span>
                    </div>

                    <div className="p-3 rounded-xl bg-canvas border border-border-subtle space-y-1.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-accent font-semibold">
                          Section 3.2: Virtual Memory & Page Tables
                        </span>
                        <span className="text-[10px] text-text-muted">Indexed • p. 42</span>
                      </div>
                      <p className="text-[11.5px] text-text-secondary leading-normal font-sans">
                        Paging divides logical memory into uniform blocks to eliminate external fragmentation.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-canvas border border-border-subtle space-y-1.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-accent font-semibold">
                          Formula: Effective Memory Access Time (EMAT)
                        </span>
                        <span className="text-[10px] text-text-muted">Indexed • p. 42</span>
                      </div>
                      <p className="text-[11.5px] text-text-primary font-mono">
                        EMAT = α × t_TLB + (1 - α) × (t_TLB + t_Mem)
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-canvas border border-border-subtle space-y-1.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-accent font-semibold">
                          Table 3.1: TLB Hit Ratios vs Access Latency
                        </span>
                        <span className="text-[10px] text-text-muted">Indexed • p. 42</span>
                      </div>
                      <p className="text-[11.5px] text-text-secondary leading-normal font-sans">
                        95% hit ratio reduces average access latency from 112ns to 17ns.
                      </p>
                    </div>
                  </div>
                )}

                {activeStep === 2 && (
                  /* STEP 03 PREVIEW: Ask Questions Naturally */
                  <div className="space-y-3.5 animate-in fade-in duration-200">
                    {/* User Prompt 1 */}
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl px-4 py-2.5 bg-surface-elevated text-xs sm:text-[13px] font-medium text-text-primary leading-relaxed shadow-2xs">
                        Summarize the trade-offs between paging and segmentation.
                      </div>
                    </div>

                    {/* User Prompt 2 */}
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl px-4 py-2.5 bg-surface-elevated text-xs sm:text-[13px] font-medium text-text-primary leading-relaxed shadow-2xs">
                        Compare key findings on memory access times across both uploaded PDFs.
                      </div>
                    </div>

                    {/* Simulated Composer Bar */}
                    <div className="mt-4 p-2.5 rounded-xl bg-canvas border border-accent/40 flex items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-center gap-2 text-xs text-text-muted min-w-0">
                        <MessageSquare size={14} className="text-accent shrink-0" />
                        <span className="truncate">
                          Ask anything across your course notes or papers...
                        </span>
                      </div>
                      <button
                        type="button"
                        className="w-7 h-7 rounded-lg bg-accent text-accent-fg flex items-center justify-center shrink-0 active:scale-[0.98] cursor-pointer"
                      >
                        <Send size={12} />
                      </button>
                    </div>
                  </div>
                )}

                {activeStep === 3 && (
                  /* STEP 04 PREVIEW: Verify Every Citation */
                  <div className="space-y-3 font-sans text-xs animate-in fade-in duration-200">
                    {/* Grounded AI Answer */}
                    <div className="p-3.5 rounded-xl bg-canvas border border-border-subtle space-y-2">
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-text-secondary">
                        <Sparkles size={13} className="text-accent" />
                        <span>NexusNode Synthesis</span>
                      </div>
                      <p className="leading-relaxed text-text-primary text-[12.5px]">
                        Paging completely eliminates external fragmentation by assigning
                        fixed frames, though it incurs minor internal fragmentation and page-table traversal penalties{" "}
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-accent-soft border border-accent/40 text-accent font-mono text-[11px] font-semibold">
                          <Check size={11} />
                          [1] Page 42
                        </span>
                        .
                      </p>
                    </div>

                    {/* Highlighted Passage Coordinate */}
                    <div className="p-3 rounded-xl bg-accent-soft/40 border border-accent/30 space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10px] text-accent font-semibold uppercase">
                        <span>Original Document Excerpt</span>
                        <span>Page 42, Paragraph 3</span>
                      </div>
                      <p className="text-[11.5px] text-text-secondary leading-normal italic">
                        &ldquo;...fixed-size frame allocation prevents external fragmentation while maintaining linear addressing across virtual boundaries...&rdquo;
                      </p>
                    </div>

                    {/* Strict Verification Footer */}
                    <div className="p-2.5 rounded-lg bg-surface-elevated border border-border-subtle flex items-center justify-between text-[11px] font-mono">
                      <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                        <ShieldCheck size={14} />
                        <span>Verified from Page 42</span>
                      </div>
                      <span className="text-text-muted">Zero Hallucination</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Step Indicator Footer */}
              <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-xs text-text-muted">
                <span>Click any step on the left to inspect</span>
                <span className="font-mono text-[11px]">
                  Step {activeStep + 1} of {STEPS.length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM WORKSPACE CTA */}
        <div className="relative z-10 w-full max-w-4xl mx-auto rounded-3xl p-8 sm:p-14 border border-border-subtle bg-surface text-center shadow-lg mt-14 sm:mt-16">
          <div className="max-w-2xl mx-auto space-y-5">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-text-primary leading-tight">
              Turn your documents into <br />
              <span className="font-serif italic font-normal text-accent">
                instant verified answers.
              </span>
            </h2>

            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              Synthesize hundreds of pages in seconds with verified, page-accurate
              citations.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() =>
                  router.push(user ? "/dashboard?page=overview" : "/auth/register")
                }
                className="h-11 px-6 rounded-full bg-accent text-accent-fg font-semibold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 shadow-xs"
              >
                <span>{user ? "Dashboard" : "Get Started"}</span>
                <ArrowRight size={15} />
              </button>

              <button
                type="button"
                onClick={() =>
                  router.push(user ? "/dashboard?page=documents" : "/auth/login")
                }
                className="h-11 px-6 rounded-full text-text-primary border border-border-subtle bg-surface hover:bg-surface-elevated font-medium text-sm active:scale-[0.98] transition-all cursor-pointer"
              >
                <span>{user ? "Upload a PDF" : "Login"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
