"use client";

import HomeBackground from "@/components/Home/HomeBackground";
import HeroSection from "@/components/Home/HeroSection";
import InteractiveDemoSection from "@/components/Home/InteractiveDemoSection";
import InteractiveShowcase from "@/components/Home/InteractiveShowcase";
import PartnersSection from "@/components/Home/PartnersSection";
import NarrativePipeline from "@/components/Home/NarrativePipeline";

export default function HomePage() {
  return (
    <div className="relative min-h-screen bg-canvas text-text-primary font-sans selection:bg-accent-soft transition-colors duration-200">
      <HomeBackground />
      <div className="relative z-10 flex flex-col w-full overflow-hidden items-center">
        <HeroSection />
        <InteractiveDemoSection />
        <InteractiveShowcase />
        <PartnersSection />
        <NarrativePipeline />
      </div>
    </div>
  );
}
