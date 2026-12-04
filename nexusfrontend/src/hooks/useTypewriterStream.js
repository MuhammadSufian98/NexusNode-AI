"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Smoothly paces incoming SSE stream tokens via requestAnimationFrame (~62 chars/sec),
 * accelerating smoothly when buffered text exceeds 360 characters so long answers never lag.
 * Continues pacing until the full buffer is rendered even after the network stream closes.
 *
 * @param {string} content
 * @param {boolean} isStreaming - True while the network stream is still open
 * @param {boolean} [shouldAnimate=false] - True if this message should animate (e.g. live response)
 * @returns {{ displayedText: string, isTypingComplete: boolean }}
 */
export function useTypewriterStream(content, isStreaming, shouldAnimate = false) {
  const safeContent = content || "";
  const fullStreamBufferRef = useRef(safeContent);
  const [displayedLength, setDisplayedLength] = useState(() =>
    shouldAnimate || isStreaming ? 0 : safeContent.length
  );

  useEffect(() => {
    fullStreamBufferRef.current = safeContent;
  }, [safeContent]);

  const isAnimating = shouldAnimate || isStreaming;
  const isCaughtUp = displayedLength >= safeContent.length;

  useEffect(() => {
    if (!isAnimating) return;

    let rafId = null;
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const targetLen = fullStreamBufferRef.current.length;

      setDisplayedLength((prev) => {
        if (prev >= targetLen) return prev;
        const remaining = targetLen - prev;
        const speed = remaining > 360 ? 62 + (remaining - 360) * 0.5 : 62;
        const step = Math.max(1, Math.round(speed * dt));
        return Math.min(targetLen, prev + step);
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isAnimating]);

  if (!isAnimating) {
    return {
      displayedText: safeContent,
      isTypingComplete: true,
    };
  }

  return {
    displayedText: safeContent.slice(0, displayedLength),
    isTypingComplete: !isStreaming && isCaughtUp,
  };
}
