"use client";

import HomeBackground from "@/components/Home/HomeBackground";
import HeroSection from "@/components/Home/HeroSection";
import InteractiveDemoSection from "@/components/Home/InteractiveDemoSection";
import InteractiveShowcase from "@/components/Home/InteractiveShowcase";
import PartnersSection from "@/components/Home/PartnersSection";
import HowItWorks from "@/components/Home/HowItWorks";
import Footer from "@/components/Home/Footer";

export default function HomePage() {
  return (
    <div className="relative min-h-screen bg-transparent text-text-primary font-sans selection:bg-accent-soft">
      <HomeBackground />
      <div className="relative z-10 flex flex-col w-full overflow-hidden items-center">
        <HeroSection />
        <InteractiveDemoSection />
        <InteractiveShowcase />
        <PartnersSection />
        <HowItWorks />
        <Footer />
      </div>
    </div>
  );
}
