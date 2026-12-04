"use client";

import React from "react";
import { SystemStateScreen } from "@/components/ui/SystemStateScreen";

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en">
      <body className="bg-canvas text-text-primary antialiased">
        <SystemStateScreen
          variant="error"
          error={error}
          onReset={() => reset?.()}
        />
      </body>
    </html>
  );
}
