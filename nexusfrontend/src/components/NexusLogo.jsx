"use client";

import React from "react";
import Image from "next/image";

export function NexusLogo({ size = 32, className = "" }) {
  return (
    <div
      className={`relative shrink-0 flex items-center justify-center transition-transform duration-200 ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/favicon/logo.png"
        alt="NexusNode"
        width={size}
        height={size}
        className="w-full h-full object-contain"
        priority
      />
    </div>
  );
}

export const SufianLogo = NexusLogo;
export default NexusLogo;
