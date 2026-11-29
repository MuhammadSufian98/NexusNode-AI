"use client";

import React, { useState, useEffect } from "react";
import { ShieldCheck } from "lucide-react";



const BENCHMARKS = [
  {
    metric: "98.5%",
    label: "Verified Citation Accuracy",
    sub: "Benchmarked on technical textbooks",
  },
  {
    metric: "0.0%",
    label: "Fabricated Claims",
    sub: "Strict grounding mode enabled",
  },
  {
    metric: "220+",
    label: "Pages Indexed per PDF",
    sub: "Zero manual chunking required",
  },
  {
    metric: "< 1.8s",
    label: "Passage Lookup",
    sub: "Direct page coordinate jump",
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

  // Window listeners to clear active card focus when clicking outside or pressing Escape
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
      id="testimonials"
      className="relative z-40 w-full bg-canvas text-text-primary py-24 sm:py-32 border-t border-border-subtle overflow-hidden font-sans select-none"
    >
      {/* 1. TOP HEADER & 4-COLUMN ACCURACY STRIP */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-14 sm:mb-16">
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-14">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] text-text-primary leading-[1.12]">
            Trusted when{" "}
            <span className="font-serif italic font-normal text-accent">
              every citation matters.
            </span>
          </h2>
          <p className="mt-3.5 text-base sm:text-lg text-text-secondary leading-relaxed">
            Evaluated on over 1,400 technical documents with verified source grounding.
          </p>
        </div>

        {/* 4-Column Tabular-Nums Accuracy Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle bg-surface border border-border-subtle rounded-3xl p-6 sm:p-8 shadow-2xs">
          {BENCHMARKS.map((item, idx) => (
            <div
              key={item.label}
              className={`flex flex-col justify-center ${
                idx === 0
                  ? "pb-5 sm:pb-0 sm:pr-6"
                  : idx === 1
                  ? "pb-5 sm:pb-0 sm:px-6"
                  : idx === 2
                  ? "pt-5 sm:pt-0 sm:px-6"
                  : "pt-5 sm:pt-0 sm:pl-6"
              }`}
            >
              <div className="font-mono text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-accent tabular-nums">
                {item.metric}
              </div>
              <div className="text-sm font-semibold text-text-primary mt-2">
                {item.label}
              </div>
              <div className="text-xs text-text-muted mt-0.5 font-normal">
                {item.sub}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. INFINITE MARQUEE WITH INTERACTIVE HOVER + CLICK/FOCUS PAUSE */}
      <div
        className="w-full relative"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Left Edge Fade Mask */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28 bg-gradient-to-r from-[var(--color-canvas)] to-transparent z-10"
        />

        {/* Right Edge Fade Mask */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28 bg-gradient-to-l from-[var(--color-canvas)] to-transparent z-10"
        />

        {/* Infinite Scrolling Flex Track */}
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
                className={`w-[340px] sm:w-[390px] shrink-0 rounded-2xl p-6 sm:p-7 border transition-all duration-200 cursor-pointer select-none flex flex-col justify-between gap-5 ${
                  isSelected
                    ? "bg-surface-elevated border-accent ring-2 ring-accent/20 -translate-y-1 shadow-md"
                    : "bg-surface border-border-subtle hover:border-accent/50 hover:-translate-y-1 shadow-2xs"
                }`}
              >
                {/* Active Focus Notification Pill */}
                {isSelected && (
                  <div className="flex items-center justify-between font-mono text-[10.5px] text-accent font-semibold -mb-2">
                    <span>Focused • Click outside or Esc to resume</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                  </div>
                )}

                {/* Quote Content */}
                <p className="text-sm sm:text-[15px] text-text-secondary leading-relaxed font-normal">
                  &ldquo;{item.quote}&rdquo;
                </p>

                {/* Author Block */}
                <div className="pt-4 border-t border-border-subtle flex items-center justify-between">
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
