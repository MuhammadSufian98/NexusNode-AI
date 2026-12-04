"use client";

import React, { useEffect } from "react";
import { SystemStateScreen } from "@/components/ui/SystemStateScreen";

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error("[App ErrorBoundary]", error);
  }, [error]);

  return (
    <SystemStateScreen
      variant="error"
      error={error}
      onReset={() => reset?.()}
    />
  );
}
