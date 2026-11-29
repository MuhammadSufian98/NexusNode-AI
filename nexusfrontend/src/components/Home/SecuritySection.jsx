"use client";

import React from "react";
import {
  ShieldCheck,
  Lock,
  FileCheck2,
  Database,
  CheckCircle,
  KeyRound,
} from "lucide-react";

const SECURITY_PILLARS = [
  {
    icon: Lock,
    tag: "STRICT PRIVACY",
    title: "Zero Model Training Guarantee",
    desc: "Your uploaded PDFs, lecture notes, and research syntheses are never retained or repurposed to train or fine-tune public foundation models.",
  },
  {
    icon: KeyRound,
    tag: "AES-256 ENCRYPTION",
    title: "Encrypted at Rest & In-Flight",
    desc: "All document blobs and high-dimensional vector embeddings are protected by military-grade AES-256 encryption with TLS 1.3 transport security.",
  },
  {
    icon: FileCheck2,
    tag: "DETERMINISTIC GUARDRAILS",
    title: "Audited Refusal Architecture",
    desc: "If a user query lacks factual grounding in your document vault, our engine executes an audited refusal rather than risk synthetic hallucinations.",
  },
  {
    icon: Database,
    tag: "TENANT ISOLATION",
    title: "Row-Level Vector Partitioning",
    desc: "Semantic vector collections are partitioned by user workspace and tenant identity, eliminating cross-account leakage and ensuring sub-2ms lookup.",
  },
];

const COMPLIANCE_BADGES = [
  "SOC 2 Type II Aligned",
  "HIPAA Ready Infrastructure",
  "GDPR & CCPA Compliant",
  "End-to-End TLS 1.3 Transport",
];

export default function SecuritySection() {
  return (
    <section
      id="security"
      className="relative w-full py-20 sm:py-28 bg-canvas text-text-primary font-sans border-b border-border-subtle select-none overflow-hidden"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-start pb-14 sm:pb-16 border-b border-border-subtle">
          <div className="lg:col-span-7 space-y-3">
            <p className="text-[11px] font-mono tracking-wider uppercase text-text-muted font-bold">
              SECURITY & DATA GOVERNANCE
            </p>
            <h2 className="text-3xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-text-primary leading-[1.08]">
              Guaranteed Grounding. <br />
              <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-accent to-accent-secondary">
                Zero Model Training.
              </span>
            </h2>
          </div>

          <div className="lg:col-span-5 lg:pt-6">
            <p className="text-text-secondary text-sm sm:text-base leading-relaxed">
              We engineer document intelligence for academic institutions, medical researchers, and enterprise teams who require non-negotiable data isolation, strict mathematical grounding, and zero leakage.
            </p>
          </div>
        </div>

        {/* 4 Security Pillars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 pt-12 sm:pt-16">
          {SECURITY_PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <div
                key={idx}
                className="group rounded-2xl border border-border-subtle bg-surface p-6 sm:p-8 flex flex-col justify-between gap-6 transition-all duration-300 hover:border-accent/40 hover:shadow-xs"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-border-subtle flex items-center justify-center text-accent group-hover:scale-105 transition-transform duration-300">
                      <Icon size={18} />
                    </div>
                    <span className="font-mono text-[10px] font-semibold tracking-widest uppercase text-accent px-2.5 py-1 rounded-full bg-accent/8 border border-accent/15">
                      {pillar.tag}
                    </span>
                  </div>

                  <h3 className="text-lg sm:text-xl font-bold tracking-tight text-text-primary">
                    {pillar.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>

                <div className="pt-2 border-t border-border-subtle/60 flex items-center gap-2 text-xs font-mono text-text-muted">
                  <CheckCircle size={13} className="text-emerald-500 shrink-0" />
                  <span>Continuous verification active</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Compliance & Standards Row */}
        <div className="mt-12 sm:mt-16 pt-8 border-t border-border-subtle flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-accent shrink-0" />
            <span className="font-mono text-xs font-semibold text-text-secondary uppercase tracking-wider">
              ENTERPRISE COMPLIANCE BENCHMARKS
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {COMPLIANCE_BADGES.map((badge, idx) => (
              <span
                key={idx}
                className="px-3 py-1 rounded-lg bg-surface border border-border-subtle font-mono text-xs text-text-secondary"
              >
                {badge}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
