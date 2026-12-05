"use client";

/**
 * Dispatches a global reaction event to the floating 3D Nexo companion.
 * Safe no-op during SSR.
 * @param {{ mood?: "idle"|"petting"|"zooming"|"dizzy"|"celebrating", message?: string, targetSelector?: string, durationMs?: number }} detail
 */
export function triggerNexoReaction(detail = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("nexo:react", { detail }));
}
