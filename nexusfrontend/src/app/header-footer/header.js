"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Menu,
  X,
  LayoutDashboard,
  LogIn,
} from "lucide-react";
import { useAuth } from "@/store/authStore";
import ThemeToggle from "@/components/ThemeToggle";
import NexusLogo from "@/components/NexusLogo";

const emptySubscribe = () => () => {};

export default function Header() {
  const [isAtTop, setIsAtTop] = useState(true);
  const [isHidden, setIsHidden] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const user = useAuth((state) => state.user);

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [mobileMenuOpen]);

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

    const handleScroll = (e) => {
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

  const isUserAuthenticated = mounted && Boolean(user);

  return (
    <div
      className={`fixed top-0 inset-x-0 z-50 px-4 sm:px-6 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isHidden && !mobileMenuOpen
          ? "-translate-y-[130%] pointer-events-none"
          : "translate-y-0"
      }`}
    >
      <header
        className={`transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] mx-auto flex items-center justify-between ${
          isAtTop
            ? "max-w-6xl h-16 px-2 bg-transparent border-b border-border-subtle/60 rounded-none shadow-none"
            : "max-w-4xl h-[52px] mt-3 px-4 rounded-full bg-surface/95 border border-border-subtle shadow-[0_8px_30px_rgba(0,0,0,0.08)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.35)] backdrop-blur-md"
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
            className={`font-semibold tracking-tight text-text-primary transition-all duration-300 ${
              isAtTop ? "text-[15px]" : "text-[14px]"
            }`}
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
              className="text-[13.5px] font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
            >
              {item.name}
            </Link>
          ))}
        </nav>

        {/* Right: Theme Toggle + Single Auth-Aware CTA Button */}
        <div className="hidden md:flex items-center gap-2.5">
          <ThemeToggle />

          {isUserAuthenticated ? (
            <Link href="/dashboard?page=overview">
              <button
                type="button"
                className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-accent text-accent-fg text-[13px] font-semibold tracking-[-0.01em] shadow-sm hover:brightness-110 hover:-translate-y-[0.5px] active:translate-y-0 active:scale-[0.98] transition-all duration-150 cursor-pointer"
              >
                <LayoutDashboard size={14} />
                <span>Dashboard</span>
              </button>
            </Link>
          ) : (
            <Link href="/auth/login">
              <button
                type="button"
                className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-accent text-accent-fg text-[13px] font-semibold tracking-[-0.01em] shadow-sm hover:brightness-110 hover:-translate-y-[0.5px] active:translate-y-0 active:scale-[0.98] transition-all duration-150 cursor-pointer"
              >
                <span>Login</span>
                <LogIn size={14} />
              </button>
            </Link>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle compact />

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close Menu" : "Open Menu"}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-surface text-text-primary border border-border-subtle active:scale-[0.97] transition-transform duration-160 ease-out cursor-pointer shadow-2xs"
          >
            {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden mt-2 max-w-sm mx-auto rounded-2xl border border-border-subtle bg-surface/98 shadow-2xl backdrop-blur-xl p-4 animate-in fade-in-0 zoom-in-95 duration-150">
          <nav className="flex flex-col space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.name}
                href={item.link}
                onClick={(e) => handleNavClick(e, item.link)}
                className="px-3.5 py-2.5 rounded-xl text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors"
              >
                {item.name}
              </Link>
            ))}
          </nav>

          <div className="pt-3 mt-2 border-t border-border-subtle">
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
