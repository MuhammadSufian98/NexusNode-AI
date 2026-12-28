"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Header from "@/app/header-footer/header";
import Footer from "@/app/header-footer/footer";
import { useAuth } from "@/store/authStore";
import { useThemeStore } from "@/store/themeStore";
import SmoothScrollProvider from "@/components/providers/SmoothScrollProvider";

export default function LayoutWrapper({ children }) {
  const pathname = usePathname();
  const hydrateSession = useAuth((state) => state.hydrateSession);
  const palette = useThemeStore((state) => state.palette);
  const applyCssVariables = useThemeStore((state) => state.applyCssVariables);

  const isDashboard =
    Boolean(pathname?.startsWith("/dashboard") || pathname?.startsWith("/auth"));
  const isAuthRoute = Boolean(pathname?.startsWith("/auth"));
  const isHome = pathname === "/";

  useEffect(() => {
    applyCssVariables(palette);
  }, [applyCssVariables, palette]);

  useEffect(() => {
    if (isAuthRoute) {
      return;
    }
    hydrateSession();
  }, [hydrateSession, isAuthRoute]);

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen flex flex-col bg-[var(--home-bg,var(--color-canvas))] text-[var(--color-text-primary)]">
        {/* 1. Header (Excluded on Dashboard and Login screens) */}
        {!isDashboard && <Header />}

        {/* 
          2. Main Content Container:
          - pt-16 provides matching top spacer for the fixed floating navbar
          - isDashboard resets to pt-0 so custom sidebar/workspace layouts can use 100vh directly
        */}
        <main
          className={`grow relative w-full ${
            !isDashboard ? "pt-16" : "pt-0"
          }`}
        >
          {children}
        </main>

        {/* 3. Footer (Excluded on Home where page.js renders it directly, and on Dashboard/Auth) */}
        {!isDashboard && !isHome && <Footer />}
      </div>
    </SmoothScrollProvider>
  );
}

