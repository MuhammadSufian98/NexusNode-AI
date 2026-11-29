"use client";

import React, { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import HomeBackground from "@/components/Home/HomeBackground";
import HeroSection from "@/components/Home/HeroSection";
import InteractiveShowcase from "@/components/Home/InteractiveShowcase";
import IntelligenceStack from "@/components/Home/IntelligenceStack";
import HowItWorks from "@/components/Home/HowItWorks";
import SecuritySection from "@/components/Home/SecuritySection";
import TestimonialsSection from "@/components/Home/TestimonialsSection";
import Footer from "@/components/Home/Footer";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export default function HomePage() {
  useEffect(() => {
    // Refresh ScrollTrigger once fonts and layout settle to ensure pin-spacer accuracy
    const timer = setTimeout(() => {
      ScrollTrigger.refresh();
    }, 400);

    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        ScrollTrigger.refresh();
      });
    }

    const handleLoad = () => {
      ScrollTrigger.refresh();
    };

    window.addEventListener("load", handleLoad);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("load", handleLoad);
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-canvas text-text-primary font-sans selection:bg-accent-soft overflow-x-clip">
      <HomeBackground />
      <div className="relative w-full">
        {/* Layer 1 (z-10 bg-canvas): HeroSection */}
        <div className="relative z-10 bg-canvas">
          <HeroSection />
        </div>

        {/* Layer 2 (z-20 bg-canvas relative): InteractiveShowcase */}
        <div className="relative z-20 bg-canvas">
          <InteractiveShowcase />
        </div>

        {/* Layer 3 (z-25 bg-canvas relative): IntelligenceStack ("The intelligence stack, modernized.") */}
        <div className="relative z-25 w-full bg-canvas text-text-primary border-t border-border-subtle">
          <IntelligenceStack />
        </div>

        {/* Layer 4 (z-30 relative): HowItWorks (Pinned h-screen dark theater stage) */}
        <div className="relative z-30">
          <HowItWorks />
        </div>

        {/* Layer 5 (z-40 bg-canvas relative shadow-[0_-20px_50px_rgba(0,0,0,0.25)]): SecuritySection */}
        <div className="relative z-40 bg-canvas shadow-[0_-20px_50px_rgba(0,0,0,0.25)]">
          <SecuritySection />
        </div>

        {/* Layer 6 (z-40 bg-canvas relative): TestimonialsSection */}
        <div className="relative z-40 bg-canvas">
          <TestimonialsSection />
        </div>

        {/* Layer 7 (z-50 bg-canvas relative): Single Unified Footer */}
        <div className="relative z-50 bg-canvas">
          <Footer />
        </div>
      </div>
    </div>
  );
}
