"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/store/authStore";

const emptySubscribe = () => () => {};

export default function BottomCTA() {
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const user = useAuth((state) => state.user);
  const isUserAuthenticated = mounted && Boolean(user);

  return (
    <section className="w-full bg-transparent">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24">
        <div className="rounded-3xl bg-surface border border-border-subtle p-8 sm:p-14 flex flex-col md:flex-row items-start md:items-center justify-between gap-8 shadow-xs">
          {/* Left Column: Display Headline + Concise Subtitle */}
          <div className="max-w-xl space-y-2">
            <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-text-primary leading-[1.08]">
              Ready to read with{" "}
              <span className="font-serif italic font-normal text-accent">
                complete clarity?
              </span>
            </h2>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed pt-1">
              Upload your first PDF and get page-verified answers in seconds.
            </p>
          </div>

          {/* Right Column: Single Tactile Primary Pill Button */}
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
                className="h-12 px-7 rounded-full bg-accent text-accent-fg text-sm font-semibold shadow-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
              >
                <span>{isUserAuthenticated ? "Go to Dashboard" : "Get Started Free"}</span>
                <ArrowRight size={15} />
              </button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
