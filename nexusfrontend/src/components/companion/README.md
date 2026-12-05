# Standalone 3D Soft-Body Blob Companion

A 100% self-contained, zero-app-coupled interactive 3D WebGL mascot built with **Three.js**, **React Three Fiber**, **Framer Motion**, and **Lucide Icons**. Drop `src/components/companion/` into any React or Next.js application.

## Features
- **Translucent Subsurface Gel-Orb**: `MeshPhysicalMaterial` outer shell (`transmission: 0.35`, `clearcoat: 1.0`, `ior: 1.42`) layered over a 3-zone Fresnel & subsurface core shader (`gel-indigo`, `terracotta`, `cyan`, and `auto` mood presets) with a bob-synced radial drop-shadow.
- **Window-Wide Mouse Tracking**: Smoothly damps both vertical capsule eyes (`| |`) and subtle 3D body yaw/pitch toward the cursor anywhere in the browser window, with natural ~3.2s double-blinking.
- **Organic Idle & Soft-Body Physics**: Multi-harmonic levitation, figure-eight sway, jelly breathing squash-and-stretch, vertex surface shimmer, and viewport wall/corner flattening.
- **3.0s Dizzy Stars → 2.8s Angry Head-Steam Sequence**: Rapidly shaking the orb (`speed > 750 px/s` with `>= 2` direction flips within `600ms`) triggers 3 orbiting golden 3D stars with crossed dizzy eyes for 3.0s, followed automatically by fiery V-brows, micro-shudder, and rising 3D head/ear steam puffs for 2.8s.

---

## Required Peer Dependencies

```bash
npm install three @react-three/fiber @react-three/drei framer-motion lucide-react
```

> **Next.js App Router Note:** Always import `BlobCompanion` with `next/dynamic(..., { ssr: false })` because WebGL / Three.js `<Canvas>` requires browser APIs.

---

## Quick Start

```jsx
"use client";

import dynamic from "next/dynamic";
import { CompanionProvider } from "@/components/companion";

const BlobCompanion = dynamic(
  () => import("@/components/companion").then((m) => m.BlobCompanion),
  { ssr: false }
);

export default function AppLayout({ children }) {
  return (
    <CompanionProvider
      defaultName="Nexo"
      defaultAura="gel-indigo"
      defaultPersonality="playful"
      storageKey="my_app_companion_v1"
      onStartTour={() => console.log("Start guided tour!")}
    >
      {children}
      <BlobCompanion
        size={108}
        initialCorner="bottom-right"
        boundaryPadding={{ top: 72, right: 20, bottom: 96, left: 20 }}
      />
    </CompanionProvider>
  );
}
```

---

## Props Reference

### `<CompanionProvider>`

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `defaultName` | `string` | `"Nexo"` | Display name shown in the customizer header and wake-up tooltip. |
| `defaultAura` | `"gel-indigo" \| "terracotta" \| "cyan" \| "auto"` | `"gel-indigo"` | Initial subsurface gel color aura. |
| `defaultPersonality` | `"playful" \| "scholar" \| "aggressive" \| "zen"` | `"playful"` | Initial dialogue personality mode. |
| `storageKey` | `string` | `"nexus_companion_prefs_v1"` | `localStorage` key used to persist aura, personality, mute, and sleep state. |
| `dialogueOverrides` | `object \| null` | `null` | Custom dialogue bank object merged over the built-in 120+ lines (`idleThoughts`, `pdfHover`, `uiHover`, `physicsReactions`, `workspaceEvents`). |
| `onStartTour` | `() => void \| null` | `null` | Callback invoked when the user clicks **Start Guided Tour** in the popover. |

### `<BlobCompanion>`

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `size` | `number` | `108` | Width and height (in `px`) of the companion container. |
| `boundaryPadding` | `{ top?: number, right?: number, bottom?: number, left?: number }` | `{ top: 72, right: 20, bottom: 96, left: 20 }` | Viewport safe-zone padding (in `px`) for dragging and wall-squish clamping. |
| `initialCorner` | `"bottom-right" \| "bottom-left"` | `"bottom-right"` | Initial resting corner on mount. |
| `enableHoverSensor` | `boolean` | `true` | Enables automatic hover reactions on elements with `data-companion-*` attributes. |
| `enableIdleThoughts` | `boolean` | `true` | Enables periodic ambient thought bubbles every 18–28 seconds. |

---

## Imperative Hook (`useCompanion()`) & Custom Events

Call `useCompanion()` from any client component inside `<CompanionProvider>` (or safely outside it with built-in fallback event dispatchers):

```jsx
import { useCompanion } from "@/components/companion";

function ToolbarActions() {
  const { react, nudge, triggerDizzyAngrySequence } = useCompanion();

  return (
    <>
      {/* 1. Trigger an expression & speech bubble */}
      <button
        onClick={() =>
          react({
            mood: "happy", // "idle" | "happy" | "curious" | "thinking" | "zooming" | "squished" | "dizzy" | "angry"
            text: "Saved to your workspace!",
            durationMs: 4000,
          })
        }
      >
        Save
      </button>

      {/* 2. Glide next to any DOM element to guide the user */}
      <button
        onClick={() =>
          nudge({
            targetSelector: "#export-btn",
            text: "Click here to export your report!",
            mood: "curious",
          })
        }
      >
        Guide Me
      </button>

      {/* 3. Programmatically trigger the 3.0s Dizzy -> 2.8s Angry Steam sequence */}
      <button onClick={triggerDizzyAngrySequence}>
        Shake Companion
      </button>
    </>
  );
}
```

You can also dispatch DOM custom events directly without hooks:
- `window.dispatchEvent(new CustomEvent("companion:react", { detail: { mood, text, targetSelector, durationMs } }))`
- `window.dispatchEvent(new CustomEvent("companion:shake"))`

---

## HTML Data Attributes (Zero-Code Hover Reactions)

Add `data-companion-hint` and `data-companion-label` to any HTML element to make the companion look toward it and surface a contextual tip after a 450ms hover dwell:

```html
<!-- Document / PDF item -->
<button
  data-companion-hint="pdf"
  data-companion-label="Attention_Is_All_You_Need.pdf"
>
  Open Paper
</button>

<!-- General UI action -->
<button
  data-companion-hint="ui"
  data-companion-label="Export Markdown"
>
  Export
</button>
```
