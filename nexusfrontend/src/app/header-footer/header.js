"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Menu,
  X,
  LayoutDashboard,
  LogIn,
} from "lucide-react";
import { useAuth } from "@/store/authStore";
import NexusLogo from "@/components/NexusLogo";

const emptySubscribe = () => () => {};

export default function Header() {
  const [isAtTop, setIsAtTop] = useState(true);
  const [isHidden, setIsHidden] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isStoryDark, setIsStoryDark] = useState(false);

  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const user = useAuth((state) => state.user);
  const isAuthenticated = useAuth((state) => state.isAuthenticated);
  const hasToken = React.useSyncExternalStore(
    emptySubscribe,
    () => {
      try {
        return Boolean(
          localStorage.getItem("token") ||
            localStorage.getItem("jwt") ||
            localStorage.getItem("authToken")
        );
      } catch {
        return false;
      }
    },
    () => false
  );

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [mobileMenuOpen]);

  // Listen to dataset.storyDark changes from the How It Works scroll-story section
  useEffect(() => {
    if (typeof document === "undefined") return;

    const checkStoryDark = () => {
      setIsStoryDark(document.body.dataset.storyDark === "true");
    };

    checkStoryDark();

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes" && m.attributeName === "data-story-dark") {
          checkStoryDark();
        }
      }
    });

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-story-dark"],
    });

    window.addEventListener("storyDarkChange", checkStoryDark);

    return () => {
      observer.disconnect();
      window.removeEventListener("storyDarkChange", checkStoryDark);
    };
  }, []);

  // Smart scroll listener with requestAnimationFrame throttling
  useEffect(() => {
    let lastScrollY = typeof window !== "undefined" ? window.scrollY : 0;
    let ticking = false;

    const updateScroll = () => {
      const currentScrollY =
        typeof window !== "undefined" ? Math.max(0, window.scrollY) : 0;
      const scrollDifference = currentScrollY - lastScrollY;

      // 1. Is user at the very top?
      const atTop = currentScrollY <= 36;
      setIsAtTop(atTop);

      // 2. Hide / reveal physics
      if (atTop) {
        setIsHidden(false);
      } else if (currentScrollY > 120 && scrollDifference > 6) {
        // Intentional downward scroll
        setIsHidden(true);
      } else if (scrollDifference < -4) {
        // Upward scroll
        setIsHidden(false);
      }

      lastScrollY = currentScrollY;
      ticking = false;
    };

    const handleScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateScroll);
      }
    };

    if (typeof window !== "undefined" && window.lenis) {
      window.lenis.on("scroll", handleScroll);
    }
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      if (typeof window !== "undefined" && window.lenis) {
        window.lenis.off("scroll", handleScroll);
      }
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const navItems = [
    { name: "Features", link: "#features" },
    { name: "How It Works", link: "#how-it-works" },
    { name: "Security", link: "#security" },
  ];

  const handleNavClick = (e, link) => {
    if (link?.startsWith("#")) {
      e.preventDefault();
      const target = document.querySelector(link);
      if (target) {
        if (typeof window !== "undefined" && window.lenis) {
          window.lenis.scrollTo(target, { offset: -70, duration: 1.2 });
        } else {
          target.scrollIntoView({ behavior: "smooth" });
        }
      }
      setMobileMenuOpen(false);
    }
  };

  const isUserAuthenticated = mounted && Boolean(user || isAuthenticated || hasToken);

  return (
    <div
      data-home-header="true"
      className={`fixed top-0 inset-x-0 z-50 px-4 sm:px-6 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isHidden && !mobileMenuOpen
          ? "-translate-y-[130%] pointer-events-none"
          : "translate-y-0"
      }`}
    >
      <header
        className={`transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] mx-auto flex items-center justify-between ${
          isAtTop
            ? "max-w-6xl h-16 px-4 bg-transparent rounded-none shadow-none " +
              (isStoryDark ? "border-b border-white/10" : "border-b border-border-subtle/60")
            : "max-w-4xl h-13 mt-3 px-4 rounded-full backdrop-blur-md " +
              (isStoryDark
                ? "bg-[#161618]/92 border border-white/10 text-zinc-100 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                : "bg-surface/92 border border-border-subtle shadow-lg")
        }`}
      >
        {/* Left: Brand Identity */}
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <div
            className={`transition-all duration-300 group-hover:scale-105 flex items-center justify-center ${
              isAtTop ? "w-8 h-8" : "w-7 h-7"
            }`}
          >
            <NexusLogo size={isAtTop ? 32 : 28} />
          </div>
          <span
            className={`font-semibold tracking-tight transition-all duration-300 brand-wordmark ${
              isAtTop ? "text-[15px]" : "text-[14px]"
            } ${isStoryDark ? "text-zinc-100" : "text-text-primary"}`}
          >
            NexusNode
          </span>
        </Link>

        {/* Center: Section Links */}
        <nav className="hidden md:flex items-center gap-6 sm:gap-7">
          {navItems.map((item) => (
            <Link
              key={item.name}
              href={item.link}
              onClick={(e) => handleNavClick(e, item.link)}
              className={`text-[13.5px] font-medium transition-colors duration-200 cursor-pointer ${
                isStoryDark
                  ? "text-zinc-400 hover:text-zinc-100"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {item.name}
            </Link>
          ))}
        </nav>

        {/* Right: Single Auth-Aware CTA Pill (Theme toggle removed) */}
        <div className="hidden md:flex items-center gap-2.5">
          {isUserAuthenticated ? (
            <Link href="/dashboard?page=overview">
              <button
                type="button"
                className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-accent text-accent-fg text-[13px] font-semibold tracking-[-0.01em] shadow-sm hover:brightness-110 active:scale-[0.98] transition-all duration-150 cursor-pointer"
              >
                <LayoutDashboard size={14} />
                <span>Dashboard</span>
              </button>
            </Link>
          ) : (
            <Link href="/auth/login">
              <button
                type="button"
                className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-accent text-accent-fg text-[13px] font-semibold tracking-[-0.01em] shadow-sm hover:brightness-110 active:scale-[0.98] transition-all duration-150 cursor-pointer"
              >
                <span>Login</span>
                <LogIn size={14} />
              </button>
            </Link>
          )}
        </div>

        {/* Mobile Menu Button */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close Menu" : "Open Menu"}
            className={`w-9 h-9 flex items-center justify-center rounded-full border active:scale-[0.97] transition-all duration-200 cursor-pointer shadow-2xs ${
              isStoryDark
                ? "bg-[#202023] text-zinc-100 border-white/10"
                : "bg-surface text-text-primary border-border-subtle"
            }`}
          >
            {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className={`md:hidden mt-2 max-w-sm mx-auto rounded-2xl border shadow-2xl backdrop-blur-xl p-4 animate-in fade-in-0 zoom-in-95 duration-150 ${
            isStoryDark
              ? "bg-[#161618]/98 border-white/10 text-zinc-100"
              : "bg-surface/98 border-border-subtle text-text-primary"
          }`}
        >
          <nav className="flex flex-col space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.name}
                href={item.link}
                onClick={(e) => handleNavClick(e, item.link)}
                className={`px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isStoryDark
                    ? "text-zinc-300 hover:text-white hover:bg-white/5"
                    : "text-text-secondary hover:text-text-primary hover:bg-surface-elevated"
                }`}
              >
                {item.name}
              </Link>
            ))}
          </nav>

          <div
            className={`pt-3 mt-2 border-t ${
              isStoryDark ? "border-white/10" : "border-border-subtle"
            }`}
          >
            {isUserAuthenticated ? (
              <Link
                href="/dashboard?page=overview"
                onClick={() => setMobileMenuOpen(false)}
              >
                <button
                  type="button"
                  className="w-full h-10 rounded-xl bg-accent text-accent-fg text-sm font-semibold tracking-tight shadow-sm hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LayoutDashboard size={15} />
                  <span>Dashboard</span>
                </button>
              </Link>
            ) : (
              <Link
                href="/auth/login"
                onClick={() => setMobileMenuOpen(false)}
              >
                <button
                  type="button"
                  className="w-full h-10 rounded-xl bg-accent text-accent-fg text-sm font-semibold tracking-tight shadow-sm hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Login</span>
                  <LogIn size={15} />
                </button>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
