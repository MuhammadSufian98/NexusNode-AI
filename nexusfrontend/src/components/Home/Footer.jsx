"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import NexusLogo from "@/components/NexusLogo";
import { useAuth } from "@/store/authStore";

const emptySubscribe = () => () => {};

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const user = useAuth((state) => state.user);
  const isUserAuthenticated = mounted && Boolean(user);

  const navColumns = [
    {
      title: "Product",
      links: [
        { label: "Overview", href: "#features" },
        { label: "AI Chat", href: "/dashboard" },
        { label: "My Documents", href: "/dashboard/documents" },
      ],
    },
    {
      title: "Workflow",
      links: [
        { label: "Features", href: "#features" },
        { label: "How It Works", href: "#how-it-works" },
        { label: "Security", href: "#security" },
      ],
    },
    {
      title: "Account",
      links: [
        { label: "Login", href: "/auth/login" },
        { label: "Get Started", href: "/auth/login" },
        { label: "Dashboard", href: "/dashboard?page=overview" },
      ],
    },
  ];

  return (
    <footer className="w-full bg-transparent font-sans">
      {/* 1. BOTTOM CTA CARD (Top of Footer Section) */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-14">
        <div className="rounded-3xl bg-surface border border-border-subtle p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xs">
          <div className="max-w-xl space-y-2">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] text-text-primary leading-[1.08]">
              Ready to read with{" "}
              <span className="font-serif italic font-normal text-accent">
                complete clarity?
              </span>
            </h2>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed pt-1">
              Upload your first PDF and get page-verified answers in seconds.
            </p>
          </div>

          <div className="shrink-0">
            <Link
              href={
                isUserAuthenticated
                  ? "/dashboard?page=overview"
                  : "/auth/login"
              }
            >
              <button
                type="button"
                className="h-12 px-7 rounded-full bg-accent text-accent-fg text-sm font-semibold hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 shadow-sm"
              >
                <span>
                  {isUserAuthenticated ? "Go to Dashboard" : "Get Started Free"}
                </span>
                <ArrowRight size={15} />
              </button>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. NAVIGATION & LINKS ROW */}
      <div className="border-t border-border-subtle">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            {/* Brand Summary */}
            <div className="md:col-span-5 space-y-4">
              <Link href="/" className="flex items-center gap-2.5 w-fit">
                <div className="w-8 h-8 rounded-lg bg-surface border border-border-subtle flex items-center justify-center">
                  <NexusLogo size={24} />
                </div>
                <span className="text-lg font-bold text-text-primary tracking-tight">
                  NexusNodeAi
                </span>
              </Link>
              <p className="text-sm text-text-secondary leading-relaxed max-w-sm">
                Neural document intelligence. Ask complex questions across your PDFs and get answers backed by exact page citations.
              </p>
            </div>

            {/* 3 Navigation Columns */}
            <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
              {navColumns.map((col) => (
                <div key={col.title} className="space-y-3">
                  <h4 className="text-xs font-mono font-semibold uppercase tracking-wider text-text-muted">
                    {col.title}
                  </h4>
                  <ul className="space-y-2">
                    {col.links.map((link) => (
                      <li key={link.label}>
                        <Link
                          href={link.href}
                          className="text-sm font-medium text-text-secondary hover:text-accent transition-colors"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3. MONUMENTAL FULL-WIDTH DISPLAY WORDMARK (Directly Above Copyright Bar) */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 select-none overflow-hidden">
        <div
          aria-hidden="true"
          className="w-full text-center font-semibold tracking-[-0.045em] leading-[0.9] text-text-primary/15 dark:text-text-primary/15 whitespace-nowrap"
          style={{ fontSize: "clamp(3rem, 13vw, 11rem)" }}
        >
          NexusNodeAi
        </div>
      </div>

      {/* 4. BOTTOM COPYRIGHT BAR */}
      <div className="border-t border-border-subtle">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted">
          <span>© {currentYear} NexusNodeAi. All rights reserved.</span>

          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-surface-elevated border border-border-subtle text-text-secondary font-mono text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span>All systems operational</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
