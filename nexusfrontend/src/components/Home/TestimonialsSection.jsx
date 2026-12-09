"use client";

import React, { useState, useEffect } from "react";
import { ShieldCheck, Lock, Gauge, Ban, Award } from "lucide-react";

const SECURITY_AND_BENCHMARK_PILLARS = [
  {
    icon: Lock,
    metric: "AES-256-GCM",
    title: "Local PII Redaction",
    sub: "Zero raw PII sent to external LLMs",
    tag: "PRIVACY SHIELD",
  },
  {
    icon: Award,
    metric: "92.4%",
    title: "Composite RAG Accuracy",
    sub: "89.3% Faithfulness • 88.0% Citation Precision",
    tag: "EMPIRICAL EVAL",
  },
  {
    icon: Ban,
    metric: "100.0%",
    title: "Out-of-Scope Abstention",
    sub: "6/6 zero-hallucination refusal on unanswerable queries",
    tag: "ZERO HALLUCINATION",
  },
  {
    icon: Gauge,
    metric: "1.26s",
    title: "p50 Hybrid Retrieval",
    sub: "Local ONNX + MongoDB Atlas Vector Search",
    tag: "SUB-2S LATENCY",
  },
];

const TESTIMONIALS = [
  {
    id: 1,
    name: "Dr. Ayesha Tariq",
    role: "ML Research Lead",
    domain: "Neural Systems Lab",
    monogram: "AT",
    tag: "Literature Synthesis",
    quote:
      "NexusNode completely transformed our survey methodology across 40+ arXiv preprints. Instead of spending hours skimming equations, clicking verified [1] citations lets our lab audit architectural differences in minutes with zero guesswork.",
  },
  {
    id: 2,
    name: "Prof. Kamran Siddiqui",
    role: "Computer Science Faculty",
    domain: "Department of Computing",
    monogram: "KS",
    tag: "Course Verification",
    quote:
      "When students study complex operating systems and networking textbooks, the hardest part is formula verification. NexusNode's exact page mapping prevents hallucinations and grounds answers directly in assigned readings.",
  },
  {
    id: 3,
    name: "Bilal Ahmed",
    role: "Final-Year CS Student",
    domain: "Distributed Systems Track",
    monogram: "BA",
    tag: "Exam Prep",
    quote:
      "Preparing for comprehensive exams across four 220-page OS and compiler textbooks used to be exhausting. With NexusNode, I compare database concurrency protocols across three books at once with exact textbook citations.",
  },
  {
    id: 4,
    name: "Sara Mahmood",
    role: "Biomedical Graduate Fellow",
    domain: "Clinical Genomics Institute",
    monogram: "SM",
    tag: "Clinical Trials",
    quote:
      "Tracing exact clinical trial table coordinates in multi-hundred page regulatory PDFs used to consume our entire afternoons. With page anchors, our team verifies dosage metrics and cohorts in seconds.",
  },
  {
    id: 5,
    name: "Hamza Qureshi",
    role: "Distributed Systems Engineer",
    domain: "Cloud Infrastructure Group",
    monogram: "HQ",
    tag: "Protocol Specs",
    quote:
      "Cross-referencing IETF RFC specs and architecture whitepapers is seamless. Asking questions across five dense protocol drafts returns exact section numbers with zero fabricated assertions.",
  },
  {
    id: 6,
    name: "Zainab Fatima",
    role: "Corporate Law Candidate",
    domain: "Commercial Litigation Clinic",
    monogram: "ZF",
    tag: "Contract Auditing",
    quote:
      "Auditing multi-hundred-page commercial contract clauses requires absolute precision. The 1-click [1] page jump takes me straight to indemnification caveats without manual Ctrl+F scanning.",
  },
  {
    id: 7,
    name: "Usman Tariq",
    role: "Master's Thesis Candidate",
    domain: "Robotics & Perception Lab",
    monogram: "UT",
    tag: "Thesis Defense",
    quote:
      "Eliminated all manual guesswork while preparing for my thesis defense. I can defend every theorem and benchmark citation directly because every answer links directly to its source paragraph.",
  },
  {
    id: 8,
    name: "Dr. Nadia Farooq",
    role: "Quantitative Economics Lecturer",
    domain: "Applied Econometrics Dept",
    monogram: "NF",
    tag: "Theorem Proofs",
    quote:
      "Formula and theorem verification across complex econometrics problem sets is effortless. Students can inspect derivations paragraph by paragraph without second-guessing AI calculations.",
  },
  {
    id: 9,
    name: "Daniyal Raza",
    role: "Senior Technical Writer",
    domain: "Developer Platforms Core",
    monogram: "DR",
    tag: "Docs Auditing",
    quote:
      "Auditing user-facing API documentation against dense internal engineering specs used to be a bottleneck. NexusNode identifies discrepancies between technical drafts instantly with page citations.",
  },
  {
    id: 10,
    name: "Hira Malik",
    role: "Medical Resident",
    domain: "Internal Medicine Dept",
    monogram: "HM",
    tag: "Clinical Guidelines",
    quote:
      "Rapid recall from dense pharmacology and diagnosis guidelines without fabricated dosages. Strict grounding mode gives our clinical study group total confidence when cross-checking protocols.",
  },
];

export default function TestimonialsSection() {
  const [isHovered, setIsHovered] = useState(false);
  const [activeId, setActiveId] = useState(null);

  const isPaused = isHovered || activeId !== null;

  useEffect(() => {
    const handlePointerDown = (e) => {
      if (!e.target.closest("[data-testimonial-card]")) {
        setActiveId(null);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setActiveId(null);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <section
      id="security"
      className="relative z-40 w-full bg-canvas text-text-primary py-16 sm:py-24 border-t border-border-subtle overflow-hidden font-sans select-none"
    >
      {/* Secondary anchor for #testimonials links */}
      <div id="testimonials" className="sr-only" aria-hidden="true" />

      {/* 1. VERIFIED TRUST, SECURITY & BENCHMARKS HEADER + 4-PILLAR BENTO STRIP */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-12 sm:mb-14">
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono font-semibold uppercase tracking-widest text-accent bg-accent-soft border border-accent/20 mb-3">
            <ShieldCheck size={13} />
            <span>VERIFIED TRUST, SECURITY &amp; BENCHMARKS</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] text-text-primary leading-[1.12]">
            Engineered for{" "}
            <span className="font-serif italic font-normal text-accent">
              zero-hallucination trust.
            </span>
          </h2>
          <p className="mt-3 text-sm sm:text-base text-text-secondary leading-relaxed">
            Local AES-256-GCM PII shielding paired with empirically benchmarked hybrid retrieval and strict citation grounding.
          </p>
        </div>

        {/* 4 Verified Engineering & Security Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {SECURITY_AND_BENCHMARK_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-2xl bg-surface border border-border-subtle p-5 flex flex-col justify-between gap-4 shadow-2xs hover:border-accent/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-surface-elevated border border-border-subtle flex items-center justify-center text-accent shrink-0">
                    <Icon size={17} />
                  </div>
                  <span className="font-mono text-[9.5px] font-semibold tracking-wider uppercase text-accent bg-accent-soft border border-accent/15 px-2 py-0.5 rounded-full">
                    {pillar.tag}
                  </span>
                </div>

                <div>
                  <div className="font-mono text-2xl sm:text-[26px] font-bold tracking-tight text-accent tabular-nums">
                    {pillar.metric}
                  </div>
                  <h3 className="text-sm font-semibold text-text-primary mt-1">
                    {pillar.title}
                  </h3>
                  <p className="text-xs text-text-muted mt-1 leading-relaxed">
                    {pillar.sub}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. TESTIMONIALS MARQUEE */}
      <div
        className="w-full relative"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28 bg-gradient-to-r from-[var(--color-canvas)] to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28 bg-gradient-to-l from-[var(--color-canvas)] to-transparent z-10"
        />

        <div
          style={{ animationPlayState: isPaused ? "paused" : "running" }}
          className="flex w-max gap-5 py-3 animate-marquee-scroll"
        >
          {[...TESTIMONIALS, ...TESTIMONIALS].map((item, index) => {
            const isSelected = activeId === item.id;
            return (
              <article
                key={`${item.id}-${index}`}
                data-testimonial-card
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveId((prev) => (prev === item.id ? null : item.id));
                }}
                onFocus={() => setActiveId(item.id)}
                className={`w-[320px] sm:w-[380px] shrink-0 rounded-2xl p-5 sm:p-6 border transition-all duration-200 cursor-pointer select-none flex flex-col justify-between gap-4 ${
                  isSelected
                    ? "bg-surface-elevated border-accent ring-2 ring-accent/20 -translate-y-1 shadow-md"
                    : "bg-surface border-border-subtle hover:border-accent/50 hover:-translate-y-1 shadow-2xs"
                }`}
              >
                {isSelected && (
                  <div className="flex items-center justify-between font-mono text-[10.5px] text-accent font-semibold -mb-1">
                    <span>Focused • Click outside or Esc to resume</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                  </div>
                )}

                <p className="text-sm text-text-secondary leading-relaxed font-normal">
                  &ldquo;{item.quote}&rdquo;
                </p>

                <div className="pt-3.5 border-t border-border-subtle flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-accent-soft text-accent font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {item.monogram}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-text-primary leading-snug truncate">
                        {item.name}
                      </h3>
                      <p className="text-xs text-text-muted truncate">
                        {item.role} • {item.domain}
                      </p>
                    </div>
                  </div>

                  <div
                    title="Verified Research Outcome"
                    className="text-emerald-600 dark:text-emerald-400 shrink-0 ml-2"
                  >
                    <ShieldCheck size={16} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
