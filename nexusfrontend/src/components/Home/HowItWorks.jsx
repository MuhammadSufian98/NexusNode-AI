"use client";

import React from "react";
import { Shield, GitMerge, CheckCircle2, Sparkles } from "lucide-react";

const PIPELINE_STEPS = [
  {
    step: "01",
    badge: "STEP 01 • LOCAL INGESTION",
    icon: Shield,
    title: "Local PII Shield & ONNX Indexing",
    desc: "Upload PDFs; sensitive PII is masked locally with AES-256-GCM and embedded via MiniLM-L6-v2 (384-dim vectors) without raw file exposure.",
    meta: "AES-256-GCM • 384-dim ONNX",
  },
  {
    step: "02",
    badge: "STEP 02 • HYBRID RETRIEVAL",
    icon: GitMerge,
    title: "Hybrid Dense + BM25 RRF Retrieval",
    desc: "Queries execute parallel vector search and keyword BM25 fused via Reciprocal Rank Fusion with Page-1 metadata boosting.",
    meta: "Dense + BM25 • RRF Fusion",
  },
  {
    step: "03",
    badge: "STEP 03 • VERIFIED OUTPUT",
    icon: CheckCircle2,
    title: "Cited Synthesis & Atomic Claim Audit",
    desc: "Answers generate with clickable [Document • Page X] citations, 100% out-of-scope abstention, and 1-click NLI claim verification.",
    meta: "[Doc • Page X] • NLI Audit",
  },
];

export default function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="relative z-30 w-full bg-[#0D0D0F] text-zinc-100 py-14 sm:py-20 border-t border-white/10 font-sans select-none overflow-hidden"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Compact Section Header */}
        <div className="max-w-2xl mb-10 sm:mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono font-semibold uppercase tracking-widest text-[#E07A57] bg-[#E07A57]/10 border border-[#E07A57]/20 mb-3">
            <Sparkles size={12} />
            <span>HOW IT WORKS</span>
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-[-0.03em] leading-[1.12] text-white">
            Three deterministic steps from raw PDF to{" "}
            <span className="font-serif italic font-normal text-[#E07A57]">
              verified answer.
            </span>
          </h2>
        </div>

        {/* 3-Step Horizontal Pipeline Grid */}
        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
          {/* Desktop Horizontal Connector Line */}
          <div
            aria-hidden="true"
            className="hidden md:block absolute top-11 left-[16%] right-[16%] h-px bg-gradient-to-r from-[#E07A57]/30 via-[#E07A57]/60 to-[#E07A57]/30 pointer-events-none"
          />

          {PIPELINE_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="relative rounded-2xl bg-[#151519] border border-white/10 p-5 sm:p-6 flex flex-col justify-between gap-5 hover:border-[#E07A57]/40 transition-colors"
              >
                <div className="space-y-4">
                  {/* Top Row: Step Node + Badge */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="relative z-10 w-10 h-10 rounded-xl bg-[#1C1C22] border border-[#E07A57]/35 flex items-center justify-center text-[#E07A57] shrink-0 shadow-sm">
                      <Icon size={18} />
                    </div>
                    <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-zinc-400 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
                      {item.badge}
                    </span>
                  </div>

                  {/* Step Title & Description */}
                  <div className="space-y-2">
                    <h3 className="text-base sm:text-lg font-semibold tracking-tight text-white leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-zinc-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>

                {/* Bottom Telemetry Pill */}
                <div className="pt-3 border-t border-white/10 flex items-center justify-between font-mono text-[11px] text-zinc-300">
                  <span className="text-[#E07A57] font-semibold">
                    Step {item.step}
                  </span>
                  <span className="text-zinc-400">{item.meta}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
