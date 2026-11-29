"use client";

import React from "react";

export default function HomeBackground() {
  return (
    <div
      style={{ backgroundColor: "var(--home-bg, var(--color-canvas))" }}
      className="fixed inset-0 z-0 pointer-events-none"
      aria-hidden="true"
    />
  );
}
