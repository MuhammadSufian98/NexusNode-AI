"use client";

import React from "react";

export default function HomeBackground() {
  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Dynamic ambient radial glows driven by active accent tokens */}
      <div
        className="absolute -top-32 -left-32 w-96 h-96 rounded-full blur-3xl pointer-events-none opacity-20 dark:opacity-25"
        style={{
          background: "radial-gradient(circle, var(--color-accent) 0%, transparent 70%)",
        }}
      />
      <div
        className="absolute top-1/4 -right-32 w-96 h-96 rounded-full blur-3xl pointer-events-none opacity-15 dark:opacity-20"
        style={{
          background: "radial-gradient(circle, var(--color-accent-secondary) 0%, transparent 70%)",
        }}
      />
      <div
        className="absolute -bottom-32 left-1/3 w-[32rem] h-[32rem] rounded-full blur-3xl pointer-events-none opacity-10 dark:opacity-15"
        style={{
          background: "radial-gradient(circle, var(--color-accent) 0%, transparent 70%)",
        }}
      />

      {/* Subtle modern dot mesh grid overlay */}
      <div
        className="absolute inset-0 opacity-[0.25] dark:opacity-[0.16]"
        style={{
          backgroundImage: `radial-gradient(color-mix(in srgb, var(--color-accent) 35%, transparent) 1px, transparent 1px)`,
          backgroundSize: "32px 32px",
        }}
      />
    </div>
  );
}
