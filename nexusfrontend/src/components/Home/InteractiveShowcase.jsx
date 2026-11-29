"use client";

import React, { useRef } from "react";
import { FileText } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

const LINE_1_TEXT = "Documents didn't get longer.";
const LINE_1_WORDS = LINE_1_TEXT.split(" ");

const LINE_2_TEXT = "Knowledge got buried.";
const LINE_2_WORDS = LINE_2_TEXT.split(" ");

export default function InteractiveShowcase() {
  const containerRef = useRef(null);

  useGSAP(
    () => {
      if (typeof window !== "undefined" && window.lenis) {
        window.lenis.on("scroll", ScrollTrigger.update);
      }

      const mm = gsap.matchMedia();

      // DESKTOP & TABLET: Reliable Scroll-Scrubbed Baseline Reveal (NO pin: true, NO overflow clipping)
      mm.add(
        "(prefers-reduced-motion: no-preference) and (min-width: 768px)",
        () => {
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: containerRef.current,
              start: "top 82%",
              end: "top 25%",
              scrub: 0.5,
            },
          });

          // 1. Individual characters of both headline lines rise from masked baseline
          tl.fromTo(
            ".showcase-char",
            { yPercent: 105 },
            {
              yPercent: 0,
              stagger: 0.012,
              ease: "power2.out",
              duration: 0.5,
            },
            0
          );

          // 2. Right-side paragraphs rise smoothly alongside
          tl.fromTo(
            ".showcase-para",
            { y: 22, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              stagger: 0.12,
              ease: "power2.out",
              duration: 0.45,
            },
            0.18
          );

          // 3. Both full-width canvases glide into position
          tl.fromTo(
            ".showcase-canvas",
            { y: 28, opacity: 0.85 },
            {
              y: 0,
              opacity: 1,
              stagger: 0.12,
              ease: "power2.out",
              duration: 0.5,
            },
            0.35
          );

          // 4. Clean white pathways in Canvas 2 draw smoothly from left to right
          tl.fromTo(
            ".canvas2-path",
            { strokeDashoffset: 1000 },
            {
              strokeDashoffset: 0,
              stagger: 0.08,
              ease: "power1.inOut",
              duration: 0.55,
            },
            0.42
          );
        }
      );

      // REDUCED MOTION & MOBILE: Safe immediate baseline rendering
      mm.add(
        "(prefers-reduced-motion: reduce), (max-width: 767px)",
        () => {
          gsap.set(".showcase-char, .showcase-canvas, .canvas2-path", {
            yPercent: 0,
            y: 0,
            opacity: 1,
            strokeDashoffset: 0,
          });
          gsap.set(".showcase-para", { y: 0, opacity: 1 });
        }
      );

      return () => {
        if (typeof window !== "undefined" && window.lenis) {
          window.lenis.off("scroll", ScrollTrigger.update);
        }
      };
    },
    { scope: containerRef }
  );

  return (
    <section
      ref={containerRef}
      id="features"
      className="relative w-full min-h-screen flex flex-col justify-center py-20 sm:py-28 bg-canvas text-text-primary select-none font-sans border-t border-border-subtle transition-colors duration-200"
    >
      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8">
        {/* ROW 1: ORIGINAL HEADLINE & TWO PARAGRAPHS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-end gap-8 lg:gap-12 mb-12 sm:mb-14">
          {/* Left Column: Eyebrow + 2-Line Masked Per-Character Headline */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border-subtle bg-surface mb-6 text-accent font-mono text-[11px] font-bold uppercase tracking-wider">
              <FileText size={13} />
              <span>The Document Paradox</span>
            </div>

            <h2 className="text-4xl sm:text-5xl lg:text-[60px] font-medium tracking-tight leading-[1.08]">
              {/* Line 1 */}
              <div className="block">
                {LINE_1_WORDS.map((word, wordIdx) => (
                  <span
                    key={wordIdx}
                    className="whitespace-nowrap inline-block mr-[0.25em]"
                  >
                    {word.split("").map((char, charIdx) => (
                      <span
                        key={charIdx}
                        className="inline-block overflow-hidden align-bottom pb-[0.16em] -mb-[0.16em]"
                      >
                        <span className="showcase-char inline-block will-change-transform text-text-primary">
                          {char}
                        </span>
                      </span>
                    ))}
                  </span>
                ))}
              </div>

              {/* Line 2 */}
              <div className="font-serif italic font-normal text-accent mt-1 sm:mt-2">
                {LINE_2_WORDS.map((word, wordIdx) => (
                  <span
                    key={wordIdx}
                    className="whitespace-nowrap inline-block mr-[0.25em]"
                  >
                    {word.split("").map((char, charIdx) => (
                      <span
                        key={charIdx}
                        className="inline-block overflow-hidden align-bottom pb-[0.16em] -mb-[0.16em]"
                      >
                        <span className="showcase-char inline-block will-change-transform">
                          {char}
                        </span>
                      </span>
                    ))}
                  </span>
                ))}
              </div>
            </h2>
          </div>

          {/* Right Column: Both Original Paragraphs Restored */}
          <div className="lg:col-span-5 space-y-5 text-sm sm:text-[15px] text-text-secondary leading-relaxed">
            <p className="showcase-para">
              Researchers and students are drowning in 400-page syllabi,
              unstructured slides, and scanned reading packets. Finding a
              single proof or memory offset requires tedious keyword searches
              and hours of manual ctrl+F guesswork.
            </p>
            <p className="showcase-para text-text-primary font-medium">
              NexusNode AI restructures static paper into dynamic, vectorized
              thought graphs. Ask complex questions naturally, trace every
              answer back to exact paragraph coordinates, and study from
              automated active recall cards with zero hallucination.
            </p>
          </div>
        </div>

        {/* ROW 2: TWO ULTRA-CLEAN STACKED DOT-MATRIX NODE CANVASES */}
        <div className="space-y-6">
          {/* CANVAS 1: TOP NEUTRAL DARK CARD (Your documents are a mess) */}
          <div className="showcase-canvas w-full rounded-2xl p-6 sm:p-8 overflow-hidden relative bg-[#161617] dark:bg-[#18181B] border border-border-subtle shadow-sm transition-all">
            {/* Minimal Header */}
            <div className="flex items-center justify-between">
              <h3 className="text-lg sm:text-xl font-medium tracking-tight text-zinc-400">
                Your documents are a{" "}
                <span className="text-[#FF5A36] font-semibold">mess</span>
              </h3>
              <span className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider hidden sm:inline-block">
                Fragmented Silos • Manual Ctrl+F Dead-Ends
              </span>
            </div>

            {/* Spacious Dot-Matrix Grid + Natural Organic Cubic-Bezier Network */}
            <div
              className="mt-6 h-[250px] sm:h-[270px] relative w-full rounded-xl overflow-hidden"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255,255,255,0.13) 1.5px, transparent 1.5px)",
                backgroundSize: "36px 36px",
              }}
            >
              <svg
                viewBox="0 0 1000 250"
                className="w-full h-full overflow-visible"
                fill="none"
              >
                <defs>
                  {/* Subtle dash-drift animation filter */}
                  <filter id="redGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#EF4444" floodOpacity="0.4" />
                  </filter>
                </defs>

                {/* Natural Sweeping Cubic-Bezier Curves */}
                {/* Curve 1: From Lecture PDF (y=56) wandering across to middle red ✕ */}
                <path
                  d="M 85 58 C 190 58, 220 155, 340 155 C 450 155, 490 72, 610 82 C 710 90, 760 135, 865 112"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />

                {/* Curve 2: From 400p Textbook (y=176) wandering across to bottom red ✕ */}
                <path
                  d="M 85 178 C 210 178, 250 75, 380 78 C 500 80, 530 185, 650 175 C 745 168, 795 190, 865 182"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />

                {/* Curve 3: From Ctrl+F Search (y=116) wandering across to top red ✕ */}
                <path
                  d="M 85 118 C 220 118, 300 48, 440 50 C 550 52, 630 130, 720 120 C 780 115, 810 60, 865 52"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />

                {/* Tangled Cross-Over Connections with Severed Dashes */}
                <path
                  d="M 340 155 C 360 115, 360 90, 380 78"
                  stroke="rgba(255,255,255,0.15)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <path
                  d="M 440 50 C 470 65, 475 75, 610 82"
                  stroke="rgba(255,255,255,0.15)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <path
                  d="M 610 82 C 630 125, 635 150, 650 175"
                  stroke="rgba(255,255,255,0.15)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />

                {/* Faint Traveling Pulses stalling at dead-ends */}
                <circle r="2.5" fill="rgba(255,255,255,0.5)">
                  <animateMotion
                    path="M 85 58 C 190 58, 220 155, 340 155 C 450 155, 490 72, 610 82 C 710 90, 760 135, 865 112"
                    dur="5.5s"
                    repeatCount="indefinite"
                  />
                </circle>
                <circle r="2.5" fill="rgba(255,255,255,0.5)">
                  <animateMotion
                    path="M 85 178 C 210 178, 250 75, 380 78 C 500 80, 530 185, 650 175 C 745 168, 795 190, 865 182"
                    dur="6.2s"
                    begin="1.2s"
                    repeatCount="indefinite"
                  />
                </circle>
                <circle r="2.5" fill="rgba(255,255,255,0.5)">
                  <animateMotion
                    path="M 85 118 C 220 118, 300 48, 440 50 C 550 52, 630 130, 720 120 C 780 115, 810 60, 865 52"
                    dur="5.8s"
                    begin="2.1s"
                    repeatCount="indefinite"
                  />
                </circle>

                {/* Waypoint Dots */}
                <circle cx="230" cy="100" r="3.5" fill="#FFFFFF" opacity="0.8" />
                <circle cx="340" cy="155" r="4" fill="#FFFFFF" />
                <circle cx="380" cy="78" r="4" fill="#FFFFFF" />
                <circle cx="440" cy="50" r="4" fill="#FFFFFF" />
                <circle cx="515" cy="115" r="3.5" fill="#FFFFFF" opacity="0.8" />
                <circle cx="610" cy="82" r="4" fill="#FFFFFF" />
                <circle cx="650" cy="175" r="4" fill="#FFFFFF" />
                <circle cx="720" cy="120" r="4" fill="#FFFFFF" />
                <circle cx="785" cy="180" r="3.5" fill="#FFFFFF" opacity="0.8" />

                {/* START NODES (LEFT) with Micro-Labels Underneath */}
                {/* 1. Lecture PDF */}
                <g transform="translate(56, 44)">
                  <rect width="28" height="28" rx="6" fill="#F4F4F5" />
                  <path
                    d="M9 7H15L19 11V21H9V7Z"
                    fill="none"
                    stroke="#18181B"
                    strokeWidth="1.5"
                  />
                  <line x1="12" y1="14" x2="16" y2="14" stroke="#18181B" strokeWidth="1.5" />
                  <line x1="12" y1="17" x2="16" y2="17" stroke="#18181B" strokeWidth="1.5" />
                </g>
                <text
                  x="70"
                  y="86"
                  textAnchor="middle"
                  fill="#A1A1AA"
                  fontFamily="monospace"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                >
                  Lecture PDF
                </text>

                {/* 2. Ctrl+F Search */}
                <g transform="translate(56, 104)">
                  <rect width="28" height="28" rx="6" fill="#F4F4F5" />
                  <circle cx="13" cy="13" r="5" fill="none" stroke="#18181B" strokeWidth="1.5" />
                  <line
                    x1="16.5"
                    y1="16.5"
                    x2="20"
                    y2="20"
                    stroke="#18181B"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </g>
                <text
                  x="70"
                  y="146"
                  textAnchor="middle"
                  fill="#A1A1AA"
                  fontFamily="monospace"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                >
                  Ctrl+F Search
                </text>

                {/* 3. 400p Textbook */}
                <g transform="translate(56, 164)">
                  <rect width="28" height="28" rx="6" fill="#F4F4F5" />
                  <path
                    d="M8 9C10.5 9 12 10.5 14 11C16 10.5 17.5 9 20 9V20C17.5 20 16 21 14 21C12 21 10.5 20 8 20V9Z"
                    fill="none"
                    stroke="#18181B"
                    strokeWidth="1.5"
                  />
                  <line x1="14" y1="11" x2="14" y2="21" stroke="#18181B" strokeWidth="1.5" />
                </g>
                <text
                  x="70"
                  y="206"
                  textAnchor="middle"
                  fill="#A1A1AA"
                  fontFamily="monospace"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                >
                  400p Textbook
                </text>

                {/* DEAD-END RED ✕ MARKERS (RIGHT) with Micro-Labels Underneath */}
                {/* 1. Top ✕: Forgot key formula */}
                <g transform="translate(875, 52)" filter="url(#redGlow)">
                  <circle cx="0" cy="0" r="12" fill="rgba(239, 68, 68, 0.15)" stroke="#EF4444" strokeWidth="1" />
                  <line x1="-5" y1="-5" x2="5" y2="5" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="-5" y1="5" x2="5" y2="-5" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" />
                </g>
                <text
                  x="875"
                  y="77"
                  textAnchor="middle"
                  fill="#F87171"
                  fontFamily="monospace"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                >
                  Forgot key formula
                </text>

                {/* 2. Middle ✕: Lost page source */}
                <g transform="translate(875, 112)" filter="url(#redGlow)">
                  <circle cx="0" cy="0" r="12" fill="rgba(239, 68, 68, 0.15)" stroke="#EF4444" strokeWidth="1" />
                  <line x1="-5" y1="-5" x2="5" y2="5" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="-5" y1="5" x2="5" y2="-5" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" />
                </g>
                <text
                  x="875"
                  y="137"
                  textAnchor="middle"
                  fill="#F87171"
                  fontFamily="monospace"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                >
                  Lost page source
                </text>

                {/* 3. Bottom ✕: Exam prep overload */}
                <g transform="translate(875, 182)" filter="url(#redGlow)">
                  <circle cx="0" cy="0" r="12" fill="rgba(239, 68, 68, 0.15)" stroke="#EF4444" strokeWidth="1" />
                  <line x1="-5" y1="-5" x2="5" y2="5" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="-5" y1="5" x2="5" y2="-5" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" />
                </g>
                <text
                  x="875"
                  y="207"
                  textAnchor="middle"
                  fill="#F87171"
                  fontFamily="monospace"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                >
                  Exam prep overload
                </text>
              </svg>
            </div>
          </div>

          {/* CANVAS 2: BOTTOM THEME-ADAPTIVE ACCENT CARD (Clean them up with NexusNode) */}
          <div className="showcase-canvas w-full rounded-2xl p-6 sm:p-8 overflow-hidden relative bg-accent text-accent-fg border border-white/15 shadow-lg transition-colors duration-300">
            {/* Minimal Header */}
            <div className="flex items-center justify-between">
              <h3 className="text-lg sm:text-xl font-medium tracking-tight text-accent-fg/80">
                Clean them up with{" "}
                <span className="text-accent-fg font-semibold">NexusNode</span>
              </h3>
              <span className="text-[11px] font-mono text-accent-fg/85 uppercase tracking-wider hidden sm:inline-block font-semibold">
                Page-Verified Vector Pathways • 0% Hallucination
              </span>
            </div>

            {/* Spacious Dot-Matrix Grid + 3 Natural Curved Pathways with Live Signal Pulses */}
            <div
              className="mt-6 h-[250px] sm:h-[270px] relative w-full rounded-xl overflow-hidden"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255,255,255,0.22) 1.5px, transparent 1.5px)",
                backgroundSize: "36px 36px",
              }}
            >
              <svg
                viewBox="0 0 1000 250"
                className="w-full h-full overflow-visible"
                fill="none"
              >
                <defs>
                  {/* Signal dot glow filter */}
                  <filter id="whiteSignalGlow" x="-50%" y="-50%" width="200%" height="200%">
                    <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#FFFFFF" floodOpacity="0.8" />
                  </filter>
                  <filter id="greenEndpointGlow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#22C55E" floodOpacity="0.6" />
                  </filter>
                </defs>

                {/* 3 Natural S-Curve Pathways */}
                {/* ROUTE 1: y ≈ 52 */}
                <path
                  d="M 85 52 C 220 52, 260 44, 410 48 C 560 52, 660 56, 860 52 L 910 52"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeDasharray="1000"
                  strokeDashoffset="0"
                  className="canvas2-path"
                />

                {/* ROUTE 2: y ≈ 128 */}
                <path
                  d="M 85 128 C 220 128, 260 122, 410 126 C 560 130, 660 132, 860 128 L 910 128"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeDasharray="1000"
                  strokeDashoffset="0"
                  className="canvas2-path"
                />

                {/* ROUTE 3: y ≈ 204 */}
                <path
                  d="M 85 204 C 220 204, 260 198, 410 202 C 560 206, 660 208, 860 204 L 910 204"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeDasharray="1000"
                  strokeDashoffset="0"
                  className="canvas2-path"
                />

                {/* Live Animated Glowing Signal Dots Gliding Left to Right */}
                <circle r="4" fill="#FFFFFF" filter="url(#whiteSignalGlow)">
                  <animateMotion
                    path="M 85 52 C 220 52, 260 44, 410 48 C 560 52, 660 56, 860 52 L 910 52"
                    dur="3.8s"
                    repeatCount="indefinite"
                  />
                </circle>
                <circle r="4" fill="#FFFFFF" filter="url(#whiteSignalGlow)">
                  <animateMotion
                    path="M 85 128 C 220 128, 260 122, 410 126 C 560 130, 660 132, 860 128 L 910 128"
                    dur="4.2s"
                    begin="0.9s"
                    repeatCount="indefinite"
                  />
                </circle>
                <circle r="4" fill="#FFFFFF" filter="url(#whiteSignalGlow)">
                  <animateMotion
                    path="M 85 204 C 220 204, 260 198, 410 202 C 560 206, 660 208, 860 204 L 910 204"
                    dur="3.6s"
                    begin="1.7s"
                    repeatCount="indefinite"
                  />
                </circle>

                {/* Route 1 Elements (y = 52) */}
                {/* 1. Left Start: Ask Question */}
                <circle cx="70" cy="52" r="14" fill="#FFFFFF" />
                <g transform="translate(63, 45)">
                  <path
                    d="M13 9a1 1 0 0 1-1 1H5l-3 3V3a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1z"
                    fill="none"
                    stroke="var(--color-accent)"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </g>
                <text
                  x="70"
                  y="80"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                  opacity="0.95"
                >
                  Ask Question
                </text>

                {/* Waypoint Dots */}
                <circle cx="260" cy="46" r="4.5" fill="#FFFFFF" />
                <circle cx="680" cy="55" r="4.5" fill="#FFFFFF" />

                {/* 2. Middle Processing Node: Vector Match */}
                <g transform="translate(436, 38)">
                  <rect width="28" height="28" rx="6" fill="#FFFFFF" />
                  <circle cx="13" cy="13" r="5" fill="none" stroke="var(--color-accent)" strokeWidth="1.5" />
                  <line
                    x1="16.5"
                    y1="16.5"
                    x2="20"
                    y2="20"
                    stroke="var(--color-accent)"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </g>
                <text
                  x="450"
                  y="80"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                  opacity="0.95"
                >
                  Vector Match
                </text>

                {/* 3. Right Verified Endpoint: Verified [p. 14] */}
                <circle
                  cx="925"
                  cy="52"
                  r="14"
                  fill="#22C55E"
                  filter="url(#greenEndpointGlow)"
                />
                <polyline
                  points="919 52 923 56 931 48"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text
                  x="925"
                  y="80"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="bold"
                  letterSpacing="-0.02em"
                >
                  Verified [p. 14]
                </text>

                {/* Route 2 Elements (y = 128) */}
                {/* 1. Left Start: Upload Notes */}
                <circle cx="70" cy="128" r="14" fill="#FFFFFF" />
                <g transform="translate(63, 121)">
                  <path
                    d="M9 7H15L19 11V21H9V7Z"
                    fill="none"
                    stroke="var(--color-accent)"
                    strokeWidth="1.5"
                  />
                  <line x1="12" y1="14" x2="16" y2="14" stroke="var(--color-accent)" strokeWidth="1.5" />
                </g>
                <text
                  x="70"
                  y="156"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                  opacity="0.95"
                >
                  Upload Notes
                </text>

                {/* Waypoint Dots */}
                <circle cx="260" cy="124" r="4.5" fill="#FFFFFF" />
                <circle cx="680" cy="131" r="4.5" fill="#FFFFFF" />

                {/* 2. Middle Processing Node: Page Indexing */}
                <g transform="translate(436, 114)">
                  <rect width="28" height="28" rx="6" fill="#FFFFFF" />
                  <polygon
                    points="14 7 7 11 14 15 21 11 14 7"
                    fill="none"
                    stroke="var(--color-accent)"
                    strokeWidth="1.5"
                  />
                  <polyline
                    points="7 15 14 19 21 15"
                    fill="none"
                    stroke="var(--color-accent)"
                    strokeWidth="1.5"
                  />
                </g>
                <text
                  x="450"
                  y="156"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                  opacity="0.95"
                >
                  Page Indexing
                </text>

                {/* 3. Right Verified Endpoint: Active Recall */}
                <circle
                  cx="925"
                  cy="128"
                  r="14"
                  fill="#22C55E"
                  filter="url(#greenEndpointGlow)"
                />
                <polyline
                  points="919 128 923 132 931 124"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text
                  x="925"
                  y="156"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="bold"
                  letterSpacing="-0.02em"
                >
                  Active Recall
                </text>

                {/* Route 3 Elements (y = 204) */}
                {/* 1. Left Start: Exam Prompt */}
                <circle cx="70" cy="204" r="14" fill="#FFFFFF" />
                <g transform="translate(63, 197)">
                  <path
                    d="M12 4l1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5 1.5-5z"
                    fill="var(--color-accent)"
                  />
                </g>
                <text
                  x="70"
                  y="232"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                  opacity="0.95"
                >
                  Exam Prompt
                </text>

                {/* Waypoint Dots */}
                <circle cx="260" cy="200" r="4.5" fill="#FFFFFF" />
                <circle cx="680" cy="207" r="4.5" fill="#FFFFFF" />

                {/* 2. Middle Processing Node: Citation Check */}
                <g transform="translate(436, 190)">
                  <rect width="28" height="28" rx="6" fill="#FFFFFF" />
                  <path
                    d="M14 6L8 8.5V14C8 17.5 14 21 14 21C14 21 20 17.5 20 14V8.5L14 6Z"
                    fill="none"
                    stroke="var(--color-accent)"
                    strokeWidth="1.5"
                  />
                  <polyline
                    points="11.5 13.5 13.5 15.5 16.5 11.5"
                    stroke="var(--color-accent)"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
                <text
                  x="450"
                  y="232"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                  opacity="0.95"
                >
                  Citation Check
                </text>

                {/* 3. Right Verified Endpoint: Zero Hallucination */}
                <circle
                  cx="925"
                  cy="204"
                  r="14"
                  fill="#22C55E"
                  filter="url(#greenEndpointGlow)"
                />
                <polyline
                  points="919 204 923 208 931 200"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text
                  x="925"
                  y="232"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="bold"
                  letterSpacing="-0.02em"
                >
                  Zero Hallucination
                </text>
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
