"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import NexusLogo from "@/components/NexusLogo";
import { useAuth } from "@/store/authStore";

const emptySubscribe = () => () => {};

const GithubIcon = ({ size = 16 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path d="M9 18c-4.51 2-5-2-7-2" />
  </svg>
);

const LinkedinIcon = ({ size = 16 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <rect width="4" height="12" x="2" y="9" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);

const XTwitterIcon = ({ size = 15 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const InstagramIcon = ({ size = 16 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const user = useAuth((state) => state.user);
  const isUserAuthenticated = mounted && Boolean(user);

  // Continuous pointer-lerp for single-node text gradient spotlight
  const wordmarkRef = useRef(null);
  const textRef = useRef(null);
  const targetPosRef = useRef({ x: -999, y: -999 });
  const currentPosRef = useRef({ x: -999, y: -999 });
  const intensityRef = useRef(0);
  const targetIntensityRef = useRef(0);
  const rafIdRef = useRef(null);

  React.useEffect(() => {
    let active = true;

    const animate = () => {
      // Lerp position with 0.08 damping
      const dx = targetPosRef.current.x - currentPosRef.current.x;
      const dy = targetPosRef.current.y - currentPosRef.current.y;
      currentPosRef.current.x += dx * 0.08;
      currentPosRef.current.y += dy * 0.08;

      // Lerp intensity with 0.08 damping
      const dIntensity = targetIntensityRef.current - intensityRef.current;
      intensityRef.current += dIntensity * 0.08;

      if (textRef.current) {
        const x = Math.round(currentPosRef.current.x * 10) / 10;
        const y = Math.round(currentPosRef.current.y * 10) / 10;
        const intensity = Math.min(1, Math.max(0, intensityRef.current));
        const accentPercent = Math.round(intensity * 100);

        textRef.current.style.setProperty("--spot-x", `${x}px`);
        textRef.current.style.setProperty("--spot-y", `${y}px`);
        textRef.current.style.setProperty("--spot-intensity", `${accentPercent}%`);
      }

      if (active) {
        rafIdRef.current = requestAnimationFrame(animate);
      }
    };

    rafIdRef.current = requestAnimationFrame(animate);

    return () => {
      active = false;
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  const handlePointerMove = (e) => {
    if (!textRef.current) return;
    const rect = textRef.current.getBoundingClientRect();
    targetPosRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerEnter = (e) => {
    if (!textRef.current) return;
    const rect = textRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    targetPosRef.current = { x, y };
    currentPosRef.current = { x, y };
    targetIntensityRef.current = 1;
  };

  const handlePointerLeave = () => {
    targetIntensityRef.current = 0;
  };

  const socialLinks = [
    {
      icon: <GithubIcon size={16} />,
      href: "https://github.com/MuhammadSufian98",
      label: "GitHub",
    },
    {
      icon: <LinkedinIcon size={16} />,
      href: "https://www.linkedin.com/in/muhammad-sufian-66a6bb32b/",
      label: "LinkedIn",
    },
    {
      icon: <XTwitterIcon size={14} />,
      href: "https://x.com/M_Sufian98",
      label: "X (Twitter)",
    },
    {
      icon: <InstagramIcon size={16} />,
      href: "https://www.instagram.com/muhammad_sufian98/",
      label: "Instagram",
    },
  ];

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
        { label: "Benchmarks", href: "#testimonials" },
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
    <footer className="w-full bg-canvas font-sans relative z-50">
      {/* 1. BOTTOM CTA CARD (Top of Footer Section) */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-14">
        <div className="rounded-3xl bg-surface border border-border-subtle p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xs">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-text-primary leading-[1.12]">
              Ready to read with complete clarity?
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
            {/* Brand Summary + Social Icons */}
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
                The document workspace built for verifiable research. Ask questions across your PDFs and trace every answer to its exact page.
              </p>

              {/* Restored Social Link Pill Buttons */}
              <div className="flex items-center gap-2 pt-2">
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.label}
                    className="w-9 h-9 rounded-full border border-border-subtle bg-surface text-text-secondary hover:border-accent hover:text-accent hover:-translate-y-0.5 transition-all flex items-center justify-center cursor-pointer shadow-2xs"
                  >
                    {social.icon}
                  </a>
                ))}
              </div>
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

      {/* 3. MONUMENTAL INTERACTIVE DISPLAY WORDMARK (Directly Above Copyright Bar) */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 select-none overflow-hidden">
        <div
          ref={wordmarkRef}
          onPointerMove={handlePointerMove}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          className="w-full py-2 flex justify-center overflow-hidden cursor-default select-none"
        >
          <span
            ref={textRef}
            aria-hidden="true"
            className="inline-block font-semibold tracking-[-0.045em] leading-[0.88] whitespace-nowrap transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5"
            style={{
              fontSize: "clamp(3.25rem, 13.5vw, 11.5rem)",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
              backgroundImage:
                "radial-gradient(280px circle at var(--spot-x, -999px) var(--spot-y, -999px), color-mix(in srgb, var(--color-accent) var(--spot-intensity, 0%), color-mix(in srgb, var(--color-text-primary) 18%, transparent)) 0%, color-mix(in srgb, var(--color-text-primary) 18%, transparent) 68%)",
            }}
          >
            NexusNodeAi
          </span>
        </div>
      </div>

      {/* 4. BOTTOM COPYRIGHT BAR */}
      <div className="border-t border-border-subtle">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted">
          <span>© {currentYear} NexusNodeAi. All rights reserved.</span>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  className="text-text-muted hover:text-accent transition-colors"
                >
                  {social.label}
                </a>
              ))}
            </div>

            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-surface-elevated border border-border-subtle text-text-secondary font-mono text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>All systems operational</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
