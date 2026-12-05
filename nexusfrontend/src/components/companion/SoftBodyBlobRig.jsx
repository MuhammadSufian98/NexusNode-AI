"use client";

import React, { useRef, useEffect, useMemo } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { COMPANION_AURAS } from "./CompanionContext";

const MOOD_COLORS = {
  happy: { color: "#F59E0B", top: "#FEF3C7", bottom: "#FDE68A", rim: "#FDE68A" },
  petting: { color: "#8B5CF6", top: "#FCE7F3", bottom: "#38BDF8", rim: "#F472B6" },
  celebrating: { color: "#6366F1", top: "#FEF3C7", bottom: "#22D3EE", rim: "#A5F3FC" },
  angry: { color: "#EF4444", top: "#FEE2E2", bottom: "#F97316", rim: "#FCA5A5" },
  aggressive: { color: "#EF4444", top: "#FEE2E2", bottom: "#F97316", rim: "#FCA5A5" },
  squished: { color: "#EA580C", top: "#FFEDD5", bottom: "#FB923C", rim: "#FDBA74" },
  thinking: { color: "#5B5CE6", top: "#F5F3FF", bottom: "#22D3EE", rim: "#A5F3FC" },
  zooming: { color: "#5B5CE6", top: "#F5F3FF", bottom: "#38BDF8", rim: "#A5F3FC" },
  curious: { color: "#5B5CE6", top: "#F5F3FF", bottom: "#38BDF8", rim: "#C4B5FD" },
  dizzy: { color: "#E11D48", top: "#FEF08A", bottom: "#FBBF24", rim: "#FDE047" },
};

const GEL_VERTEX_SHADER = `
  varying vec3 vNormalView;

  void main() {
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GEL_FRAGMENT_SHADER = `
  uniform vec3 uTopColor;
  uniform vec3 uCoreColor;
  uniform vec3 uBottomColor;
  uniform vec3 uRimColor;

  varying vec3 vNormalView;

  void main() {
    vec3 N = normalize(vNormalView);
    float facing = max(dot(N, vec3(0.0, 0.0, 1.0)), 0.0);

    // 1. Luminous Subsurface Core concentrated in center
    float coreWeight = pow(facing, 1.4);

    // 2. Top Crown Specular & Lavender Highlight
    float topHighlight = smoothstep(0.15, 0.95, N.y);

    // 3. Bottom Subsurface Bounce Glow
    float bottomBounce = smoothstep(0.1, -0.9, N.y);

    // 4. Crisp Glass Fresnel Edge Rim (100% invariant to cursor position)
    float fresnel = pow(1.0 - facing, 2.6);

    // Soft-box studio specular highlight
    float spec = pow(max(dot(N, normalize(vec3(-0.24, 0.66, 0.71))), 0.0), 22.0);

    vec3 col = mix(uCoreColor * 0.78, uCoreColor * 1.12, coreWeight);
    col = mix(col, uBottomColor, bottomBounce * 0.65);
    col = mix(col, uTopColor, topHighlight * 0.56);
    col += uRimColor * fresnel * 0.68;
    col += vec3(1.0) * spec * 0.42;

    float alpha = clamp(0.86 + fresnel * 0.14, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

const STEAM_PARTICLES = [
  // 6 crown head-steam puffs
  { originX: -0.24, originY: 0.94, originZ: 0.08, driftX: -0.18, rise: 1.05, speed: 1.35, offset: 0.0 },
  { originX: 0.0, originY: 0.98, originZ: 0.12, driftX: 0.06, rise: 1.18, speed: 1.5, offset: 0.22 },
  { originX: 0.24, originY: 0.94, originZ: 0.05, driftX: 0.2, rise: 1.02, speed: 1.28, offset: 0.45 },
  { originX: -0.12, originY: 0.96, originZ: -0.06, driftX: -0.1, rise: 1.12, speed: 1.42, offset: 0.68 },
  { originX: 0.14, originY: 0.96, originZ: -0.04, driftX: 0.12, rise: 1.08, speed: 1.32, offset: 0.84 },
  { originX: 0.02, originY: 1.0, originZ: 0.04, driftX: -0.04, rise: 1.22, speed: 1.6, offset: 0.52 },
  // Twin ear-vent steam jets (left & right)
  { originX: -0.92, originY: 0.34, originZ: 0.04, driftX: -0.45, rise: 0.75, speed: 1.7, offset: 0.12 },
  { originX: -0.95, originY: 0.38, originZ: -0.04, driftX: -0.52, rise: 0.82, speed: 1.7, offset: 0.62 },
  { originX: 0.92, originY: 0.34, originZ: 0.04, driftX: 0.45, rise: 0.75, speed: 1.7, offset: 0.34 },
  { originX: 0.95, originY: 0.38, originZ: -0.04, driftX: 0.52, rise: 0.82, speed: 1.7, offset: 0.84 },
];

function SoftBodyRig(props) {
  const stateRef = useRef(props);
  useEffect(() => {
    stateRef.current = props;
  }, [props]);

  const groupRef = useRef(null);
  const meshRef = useRef(null);
  const rimLight1Ref = useRef(null);
  const underLightRef = useRef(null);

  const faceGroupRef = useRef(null);
  const leftEyeRef = useRef(null);
  const rightEyeRef = useRef(null);
  const leftCrescentRef = useRef(null);
  const rightCrescentRef = useRef(null);
  const dizzyEyesGroupRef = useRef(null);
  const leftDizzyRingRef = useRef(null);
  const rightDizzyRingRef = useRef(null);
  const leftBrowRef = useRef(null);
  const rightBrowRef = useRef(null);
  const leftCheekRef = useRef(null);
  const rightCheekRef = useRef(null);

  const starsGroupRef = useRef(null);
  const starMeshRefs = useRef([]);
  const steamGroupRef = useRef(null);
  const steamMeshRefs = useRef([]);
  const thoughtOrbRef = useRef(null);

  const basePosRef = useRef(null);
  const startTimeRef = useRef(null);
  const blinkClockRef = useRef(0);
  const lastShadowColorRef = useRef("");

  const tempCoreRef = useRef(new THREE.Color());
  const tempTopRef = useRef(new THREE.Color());
  const tempBottomRef = useRef(new THREE.Color());
  const tempRimRef = useRef(new THREE.Color());

  const gelUniforms = useMemo(
    () => ({
      uTopColor: { value: new THREE.Color("#F5F3FF") },
      uCoreColor: { value: new THREE.Color("#5B5CE6") },
      uBottomColor: { value: new THREE.Color("#38BDF8") },
      uRimColor: { value: new THREE.Color("#A5F3FC") },
    }),
    []
  );

  // Cache pristine sphere vertex positions once
  useEffect(() => {
    const geo = meshRef.current?.geometry;
    if (geo?.attributes?.position && !basePosRef.current) {
      basePosRef.current = new Float32Array(geo.attributes.position.array);
    }
  }, []);

  useFrame((_, rawDelta) => {
    const nowSec = performance.now() * 0.001;
    if (startTimeRef.current === null) startTimeRef.current = nowSec;
    const t = nowSec - startTimeRef.current;
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-14 * dt);
    const slowAlpha = 1 - Math.exp(-8 * dt);

    const {
      moodRef,
      velocityRef,
      wallSquishRef,
      hoverDirRef,
      cursorRef,
      spotlightDirRef,
      personalityRef,
      skinRef,
      shadowRef,
    } = stateRef.current;

    const mood = moodRef?.current || "idle";
    const personality = personalityRef?.current || "playful";
    const skinId = skinRef?.current || "gel-indigo";
    const vel = velocityRef?.current || { vx: 0, vy: 0, speed: 0 };
    const squish = wallSquishRef?.current || { left: 0, right: 0, top: 0, bottom: 0 };
    const hoverDir = hoverDirRef?.current || { x: 0, y: 0, active: false };
    const cursor = cursorRef?.current || { x: 0, y: 0 };
    const spotlightDir = spotlightDirRef?.current || { x: 0, y: 0, active: false };

    const group = groupRef.current;
    const mesh = meshRef.current;
    const face = faceGroupRef.current;
    const leftEye = leftEyeRef.current;
    const rightEye = rightEyeRef.current;
    const leftCrescent = leftCrescentRef.current;
    const rightCrescent = rightCrescentRef.current;
    const dizzyEyesGroup = dizzyEyesGroupRef.current;
    const leftBrow = leftBrowRef.current;
    const rightBrow = rightBrowRef.current;
    const leftCheek = leftCheekRef.current;
    const rightCheek = rightCheekRef.current;
    const starsGroup = starsGroupRef.current;
    const steamGroup = steamGroupRef.current;
    const thoughtOrb = thoughtOrbRef.current;

    if (!group || !mesh || !face || !leftEye || !rightEye) return;

    // Keep main sphere rotation locked at [0, 0, 0] so normals/highlights never flip asymmetrically
    mesh.rotation.set(0, 0, 0);

    // 1. Soft-Body Vertex Wall-Flattening + Organic Shimmer Ripple
    const isZooming = mood === "zooming";
    const isAngry = mood === "angry";
    const rippleAmp = isZooming ? 0.055 : isAngry ? 0.038 : mood === "petting" ? 0.032 : 0.025;
    const rippleFreq = isZooming ? 5.2 : isAngry ? 6.0 : 1.9;
    const squishAmount = squish.left + squish.right + squish.top + squish.bottom;
    const hasSquish = squishAmount > 0.001;

    const posAttr = mesh.geometry?.attributes?.position;
    const base = basePosRef.current;
    if (posAttr && base) {
      const arr = posAttr.array;
      const leftLimit = -1 + squish.left * 0.42;
      const rightLimit = 1 - squish.right * 0.42;
      const topLimit = 1 - squish.top * 0.42;
      const bottomLimit = -1 + squish.bottom * 0.42;
      const xBulge = hasSquish ? 1 + (squish.top + squish.bottom) * 0.16 : 1;
      const yBulge = hasSquish ? 1 + (squish.left + squish.right) * 0.16 : 1;

      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i];
        const by = base[i + 1];
        const bz = base[i + 2];

        const wave =
          (Math.sin(bx * 2.7 + t * rippleFreq) *
            Math.cos(by * 2.5 + t * rippleFreq * 0.82) *
            0.65 +
            Math.sin(bz * 3.1 - t * rippleFreq * 1.2 + bx * 1.4) * 0.35) *
          rippleAmp;

        let nx = bx * (1 + wave) * xBulge;
        let ny = by * (1 + wave) * yBulge;
        const nz = bz * (1 + wave * 0.75);

        if (hasSquish) {
          if (squish.left > 0.01 && nx < leftLimit) nx = leftLimit;
          if (squish.right > 0.01 && nx > rightLimit) nx = rightLimit;
          if (squish.top > 0.01 && ny > topLimit) ny = topLimit;
          if (squish.bottom > 0.01 && ny < bottomLimit) ny = bottomLimit;
        }

        arr[i] = nx;
        arr[i + 1] = ny;
        arr[i + 2] = nz;
      }
      posAttr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }

    // 2. Fluid Organic Idle + Mood Motion + Subtle Outer Tilt (max ±0.08 rad)
    let targetX = Math.cos(t * 0.9) * 0.04;
    let targetY = Math.sin(t * 1.8) * 0.08;
    let targetScaleX = 1 + Math.sin(t * 2.2) * 0.03;
    let targetScaleY = 1 - Math.sin(t * 2.2) * 0.035;
    let targetScaleZ = 1 + Math.sin(t * 2.2) * 0.015;
    let targetRotZ = Math.sin(t * 0.65) * 0.03;

    if (mood === "petting" || mood === "happy") {
      const wobble = Math.sin(t * 9.5) * 0.07;
      targetScaleX = 1.06 + wobble * 0.35;
      targetScaleY = 0.94 - wobble * 0.35;
      targetRotZ = Math.sin(t * 5) * 0.08;
    } else if (mood === "zooming") {
      const stretch = Math.min(0.28, vel.speed / 2300);
      targetScaleX = 1 + stretch;
      targetScaleY = 1 - stretch * 0.5;
      targetRotZ = Math.atan2(-vel.vy, vel.vx || 1) * 0.22;
    } else if (mood === "dizzy") {
      targetRotZ = Math.sin(t * 14) * 0.22;
      targetX = Math.cos(t * 11) * 0.06;
      targetY = Math.sin(t * 11) * 0.05;
    } else if (mood === "angry") {
      targetX = Math.sin(t * 52) * 0.032;
      targetY = Math.abs(Math.sin(t * 6.0)) * 0.06 + Math.cos(t * 46) * 0.016;
      targetScaleX = 1.05 + Math.sin(t * 24) * 0.025;
      targetScaleY = 0.96 - Math.sin(t * 24) * 0.025;
      targetRotZ = Math.sin(t * 28) * 0.05;
    } else if (mood === "celebrating") {
      const hop = Math.abs(Math.sin(t * 6.5)) * 0.2;
      targetY = hop;
      targetScaleX = 1 - hop * 0.22;
      targetScaleY = 1 + hop * 0.32;
    } else if (mood === "aggressive" || (personality === "aggressive" && mood === "idle")) {
      targetY = Math.abs(Math.sin(t * 4.2)) * 0.075;
      targetRotZ = Math.sin(t * 5.5) * 0.055;
    } else if (mood === "curious" && hoverDir.active) {
      targetRotZ = -hoverDir.x * 0.1;
    }

    group.position.x += (targetX - group.position.x) * alpha;
    group.position.y += (targetY - group.position.y) * alpha;
    group.scale.x += (targetScaleX - group.scale.x) * alpha;
    group.scale.y += (targetScaleY - group.scale.y) * alpha;
    group.scale.z += (targetScaleZ - group.scale.z) * alpha;
    group.rotation.z += (targetRotZ - group.rotation.z) * alpha;

    // Subtle outer group positional tilt (strictly clamped to ±0.08 rad)
    const lookX =
      mood === "dizzy"
        ? Math.sin(t * 8) * 0.5
        : spotlightDir.active
          ? spotlightDir.x
          : cursor.x;
    const lookY =
      mood === "dizzy"
        ? Math.cos(t * 8) * 0.4
        : spotlightDir.active
          ? spotlightDir.y
          : cursor.y;
    const targetYaw = THREE.MathUtils.clamp(lookX * 0.08, -0.08, 0.08);
    const targetPitch = THREE.MathUtils.clamp(-lookY * 0.08, -0.08, 0.08);
    group.rotation.y += (targetYaw - group.rotation.y) * slowAlpha;
    group.rotation.x += (targetPitch - group.rotation.x) * slowAlpha;

    // Sync radial drop-shadow inversely with vertical levitation bob
    if (shadowRef?.current) {
      const bobScale = Math.max(0.72, Math.min(1.18, 1 - group.position.y * 1.15));
      const bobOpacity = Math.max(0.22, Math.min(0.55, 0.45 - group.position.y * 0.65));
      shadowRef.current.style.transform = `scale(${bobScale.toFixed(3)})`;
      shadowRef.current.style.opacity = bobOpacity.toFixed(3);
    }

    // 3. Smooth View-Space Subsurface Gel Shader Color Lerping
    const preset = COMPANION_AURAS[skinId] || COMPANION_AURAS["gel-indigo"];
    const moodOverride =
      skinId === "auto" ||
      mood === "angry" ||
      mood === "aggressive" ||
      mood === "squished" ||
      mood === "dizzy"
        ? MOOD_COLORS[mood]
        : null;

    const activeCore = moodOverride?.color || preset.color;
    const activeTop = moodOverride?.top || preset.crown || "#F5F3FF";
    const activeBottom = moodOverride?.bottom || preset.underBounce || "#38BDF8";
    const activeRim = moodOverride?.rim || preset.rim1 || "#A5F3FC";

    tempCoreRef.current.set(activeCore);
    tempTopRef.current.set(activeTop);
    tempBottomRef.current.set(activeBottom);
    tempRimRef.current.set(activeRim);

    gelUniforms.uCoreColor.value.lerp(tempCoreRef.current, slowAlpha);
    gelUniforms.uTopColor.value.lerp(tempTopRef.current, slowAlpha);
    gelUniforms.uBottomColor.value.lerp(tempBottomRef.current, slowAlpha);
    gelUniforms.uRimColor.value.lerp(tempRimRef.current, slowAlpha);

    if (rimLight1Ref.current) rimLight1Ref.current.color.lerp(tempRimRef.current, slowAlpha);
    if (underLightRef.current) underLightRef.current.color.lerp(tempBottomRef.current, slowAlpha);

    if (shadowRef?.current && lastShadowColorRef.current !== activeCore) {
      lastShadowColorRef.current = activeCore;
      shadowRef.current.style.background = `radial-gradient(circle, ${activeCore} 0%, ${activeBottom} 55%, transparent 78%)`;
    }

    // 4. Frame-Rate-Independent Eye & Brow Rig Tracking + 3.2s Double-Blink
    let targetFaceX = (spotlightDir.active ? spotlightDir.x : cursor.x) * 0.24;
    let targetFaceY = (spotlightDir.active ? spotlightDir.y : cursor.y) * 0.20;

    if (mood === "thinking") {
      targetFaceX = 0.18;
      targetFaceY = 0.20;
    } else if (spotlightDir.active) {
      targetFaceX = spotlightDir.x * 0.24;
      targetFaceY = spotlightDir.y * 0.20;
    } else if (mood === "curious" && hoverDir.active) {
      targetFaceX = hoverDir.x * 0.24;
      targetFaceY = hoverDir.y * 0.20;
    } else if (mood === "dizzy") {
      targetFaceX = Math.cos(t * 14) * 0.12;
      targetFaceY = Math.sin(t * 14) * 0.1;
    } else if (mood === "angry") {
      targetFaceX = cursor.x * 0.20 + Math.sin(t * 58) * 0.018;
      targetFaceY = cursor.y * 0.16;
    }

    face.position.x += (targetFaceX - face.position.x) * alpha;
    face.position.y += (targetFaceY - face.position.y) * alpha;

    // Smooth natural double-blink every ~3.2s
    blinkClockRef.current = (blinkClockRef.current + dt) % 3.2;
    const b = blinkClockRef.current;
    const isBlinking =
      (mood === "idle" || mood === "curious") &&
      ((b > 2.74 && b < 2.86) || (b > 2.94 && b < 3.06));

    const showDizzyEyes = mood === "dizzy";
    const showCrescents = !showDizzyEyes && (mood === "petting" || mood === "happy" || mood === "celebrating");

    leftEye.visible = !showDizzyEyes && !showCrescents;
    rightEye.visible = !showDizzyEyes && !showCrescents;
    if (leftCrescent) leftCrescent.visible = showCrescents;
    if (rightCrescent) rightCrescent.visible = showCrescents;
    if (dizzyEyesGroup) dizzyEyesGroup.visible = showDizzyEyes;

    if (showDizzyEyes) {
      if (leftDizzyRingRef.current) leftDizzyRingRef.current.rotation.z = t * 8.5;
      if (rightDizzyRingRef.current) rightDizzyRingRef.current.rotation.z = -t * 8.5;
    } else if (!showCrescents) {
      let eyeSX = 1;
      let eyeSY = isBlinking ? 0.08 : 1;
      let eyeRZ = 0;

      if (mood === "zooming" || mood === "curious") {
        eyeSX = mood === "zooming" ? 1.24 : 1.12;
        eyeSY = mood === "zooming" ? 1.26 : 1.14;
      } else if (mood === "squished") {
        eyeSX = 1.18;
        eyeSY = 0.34;
        eyeRZ = 0.38;
      } else if (mood === "angry") {
        eyeSX = 1.05;
        eyeSY = 0.78;
        eyeRZ = -0.14;
      }

      leftEye.scale.x += (eyeSX - leftEye.scale.x) * alpha;
      leftEye.scale.y += (eyeSY - leftEye.scale.y) * alpha;
      rightEye.scale.x += (eyeSX - rightEye.scale.x) * alpha;
      rightEye.scale.y += (eyeSY - rightEye.scale.y) * alpha;
      leftEye.rotation.z += (eyeRZ - leftEye.rotation.z) * alpha;
      rightEye.rotation.z += (-eyeRZ - rightEye.rotation.z) * alpha;
    }

    // 5. Eyebrows (Angry V-brows \ / & Thinking furrow)
    const showBrows =
      mood === "angry" ||
      mood === "aggressive" ||
      mood === "thinking" ||
      (personality === "aggressive" && mood === "idle");
    if (leftBrow && rightBrow) {
      leftBrow.visible = showBrows;
      rightBrow.visible = showBrows;
      const isFierce = mood === "angry" || mood === "aggressive" || personality === "aggressive";
      const targetBrowTilt = isFierce ? -0.46 : 0.14;
      const targetBrowY = isFierce ? 0.16 : 0.21;
      leftBrow.rotation.z += (targetBrowTilt - leftBrow.rotation.z) * alpha;
      rightBrow.rotation.z += (-targetBrowTilt - rightBrow.rotation.z) * alpha;
      leftBrow.position.y += (targetBrowY - leftBrow.position.y) * alpha;
      rightBrow.position.y += (targetBrowY - rightBrow.position.y) * alpha;
    }

    // 6. Rosy Cheeks (Petting / Happy)
    const showCheeks = mood === "petting" || mood === "happy" || mood === "celebrating";
    if (leftCheek && rightCheek) {
      leftCheek.visible = showCheeks;
      rightCheek.visible = showCheeks;
    }

    // 7. Orbiting 3D Golden Stars (3.0s Dizzy State)
    if (starsGroup) {
      starsGroup.visible = mood === "dizzy";
      if (mood === "dizzy") {
        starsGroup.rotation.y += dt * 4.6;
        starMeshRefs.current.forEach((star, idx) => {
          if (star) {
            star.rotation.y = t * 5.0 + idx;
            star.rotation.x = Math.sin(t * 4.0 + idx) * 0.4;
          }
        });
      }
    }

    // 8. Animated 3D Head-Steam & Twin Ear-Vent Smoke Puffs (2.8s Angry State)
    if (steamGroup) {
      const showSteam = mood === "angry";
      steamGroup.visible = showSteam;
      if (showSteam) {
        STEAM_PARTICLES.forEach((p, idx) => {
          const puff = steamMeshRefs.current[idx];
          if (!puff) return;
          const phase = (t * p.speed + p.offset) % 1;
          puff.position.x = p.originX + p.driftX * phase;
          puff.position.y = p.originY + p.rise * phase;
          puff.position.z = p.originZ + Math.sin(phase * Math.PI) * 0.08;
          const s = 0.42 + phase * 1.05;
          puff.scale.set(s, s, s);
          if (puff.material) {
            puff.material.opacity = Math.sin(phase * Math.PI) * 0.62;
          }
        });
      }
    }

    // 9. Floating Mini Thought-Orb (Thinking)
    if (thoughtOrb) {
      thoughtOrb.visible = mood === "thinking";
      if (mood === "thinking") {
        thoughtOrb.position.y = 1.15 + Math.sin(t * 4) * 0.08;
        const s = 0.9 + Math.sin(t * 5) * 0.15;
        thoughtOrb.scale.set(s, s, s);
      }
    }
  });

  return (
    <>
      {/* Symmetric, View-Consistent Studio Rim Lights */}
      <hemisphereLight args={["#F5F3FF", "#38BDF8", 1.15]} />
      <pointLight position={[-2.5, 2.2, 3.5]} intensity={1.8} color="#FFFFFF" />
      <pointLight ref={rimLight1Ref} position={[2.6, 1.4, 3.2]} intensity={1.6} color="#A5F3FC" />
      <pointLight ref={underLightRef} position={[0, -2.4, 1.8]} intensity={1.4} color="#38BDF8" />

      <group ref={groupRef}>
        {/* Single-Pass View-Space Subsurface Gel Orb */}
        <mesh ref={meshRef}>
          <sphereGeometry args={[1, 36, 36]} />
          <shaderMaterial
            vertexShader={GEL_VERTEX_SHADER}
            fragmentShader={GEL_FRAGMENT_SHADER}
            uniforms={gelUniforms}
            transparent
          />
        </mesh>

        {/* Expressive Eye & Brow Rig */}
        <group ref={faceGroupRef} position={[0, 0.04, 0.94]}>
          {/* Crisp Vertical Capsule Eyes (| |) */}
          <mesh ref={leftEyeRef} position={[-0.25, 0, 0]}>
            <capsuleGeometry args={[0.075, 0.17, 12, 24]} />
            <meshStandardMaterial
              color="#EFF6FF"
              emissive="#EFF6FF"
              emissiveIntensity={1.6}
              roughness={0.12}
            />
          </mesh>
          <mesh ref={rightEyeRef} position={[0.25, 0, 0]}>
            <capsuleGeometry args={[0.075, 0.17, 12, 24]} />
            <meshStandardMaterial
              color="#EFF6FF"
              emissive="#EFF6FF"
              emissiveIntensity={1.6}
              roughness={0.12}
            />
          </mesh>

          {/* Happy Crescent Eyes (^ ^) */}
          <mesh ref={leftCrescentRef} position={[-0.25, -0.02, 0]} visible={false}>
            <torusGeometry args={[0.1, 0.032, 10, 22, Math.PI]} />
            <meshStandardMaterial color="#EFF6FF" emissive="#EFF6FF" emissiveIntensity={1.3} roughness={0.15} />
          </mesh>
          <mesh ref={rightCrescentRef} position={[0.25, -0.02, 0]} visible={false}>
            <torusGeometry args={[0.1, 0.032, 10, 22, Math.PI]} />
            <meshStandardMaterial color="#EFF6FF" emissive="#EFF6FF" emissiveIntensity={1.3} roughness={0.15} />
          </mesh>

          {/* Dizzy Crossed (> <) & Spinning Ring Eyes */}
          <group ref={dizzyEyesGroupRef} visible={false}>
            <group position={[-0.26, 0, 0.02]}>
              <mesh position={[0, 0.045, 0]} rotation={[0, 0, -0.48]}>
                <boxGeometry args={[0.19, 0.042, 0.04]} />
                <meshStandardMaterial color="#FEF08A" emissive="#FACC15" emissiveIntensity={1.4} />
              </mesh>
              <mesh position={[0, -0.045, 0]} rotation={[0, 0, 0.48]}>
                <boxGeometry args={[0.19, 0.042, 0.04]} />
                <meshStandardMaterial color="#FEF08A" emissive="#FACC15" emissiveIntensity={1.4} />
              </mesh>
              <mesh ref={leftDizzyRingRef} position={[0, 0, -0.02]}>
                <torusGeometry args={[0.13, 0.018, 8, 20, Math.PI * 1.45]} />
                <meshStandardMaterial color="#FDE047" emissive="#FBBF24" emissiveIntensity={1.2} />
              </mesh>
            </group>
            <group position={[0.26, 0, 0.02]}>
              <mesh position={[0, 0.045, 0]} rotation={[0, 0, 0.48]}>
                <boxGeometry args={[0.19, 0.042, 0.04]} />
                <meshStandardMaterial color="#FEF08A" emissive="#FACC15" emissiveIntensity={1.4} />
              </mesh>
              <mesh position={[0, -0.045, 0]} rotation={[0, 0, -0.48]}>
                <boxGeometry args={[0.19, 0.042, 0.04]} />
                <meshStandardMaterial color="#FEF08A" emissive="#FACC15" emissiveIntensity={1.4} />
              </mesh>
              <mesh ref={rightDizzyRingRef} position={[0, 0, -0.02]}>
                <torusGeometry args={[0.13, 0.018, 8, 20, Math.PI * 1.45]} />
                <meshStandardMaterial color="#FDE047" emissive="#FBBF24" emissiveIntensity={1.2} />
              </mesh>
            </group>
          </group>

          {/* Expressive V-Brows (\ /) */}
          <mesh ref={leftBrowRef} position={[-0.25, 0.16, 0.06]} visible={false}>
            <boxGeometry args={[0.24, 0.048, 0.045]} />
            <meshStandardMaterial color="#1C1917" roughness={0.25} />
          </mesh>
          <mesh ref={rightBrowRef} position={[0.25, 0.16, 0.06]} visible={false}>
            <boxGeometry args={[0.24, 0.048, 0.045]} />
            <meshStandardMaterial color="#1C1917" roughness={0.25} />
          </mesh>

          {/* Rosy Cheeks */}
          <mesh ref={leftCheekRef} position={[-0.42, -0.14, -0.04]} visible={false}>
            <sphereGeometry args={[0.09, 14, 14]} />
            <meshStandardMaterial color="#FB7185" emissive="#F43F5E" emissiveIntensity={0.45} roughness={0.4} />
          </mesh>
          <mesh ref={rightCheekRef} position={[0.42, -0.14, -0.04]} visible={false}>
            <sphereGeometry args={[0.09, 14, 14]} />
            <meshStandardMaterial color="#FB7185" emissive="#F43F5E" emissiveIntensity={0.45} roughness={0.4} />
          </mesh>
        </group>

        {/* 3 Orbiting Golden 3D Stars (3.0s Dizzy State) */}
        <group ref={starsGroupRef} position={[0, 1.18, 0]} rotation={[0.24, 0, -0.1]} visible={false}>
          {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((angle, idx) => (
            <mesh
              key={idx}
              ref={(el) => {
                starMeshRefs.current[idx] = el;
              }}
              position={[Math.cos(angle) * 0.68, 0, Math.sin(angle) * 0.68]}
              rotation={[0.4, angle, 0.3]}
            >
              <octahedronGeometry args={[0.14, 0]} />
              <meshStandardMaterial
                color="#FDE047"
                emissive="#FBBF24"
                emissiveIntensity={1.15}
                roughness={0.15}
                metalness={0.35}
              />
            </mesh>
          ))}
        </group>

        {/* Animated 3D Head-Steam & Ear-Vent Smoke Puffs (2.8s Angry State) */}
        <group ref={steamGroupRef} visible={false}>
          {STEAM_PARTICLES.map((p, idx) => (
            <mesh
              key={idx}
              ref={(el) => {
                steamMeshRefs.current[idx] = el;
              }}
              position={[p.originX, p.originY, p.originZ]}
            >
              <sphereGeometry args={[0.15, 14, 14]} />
              <meshStandardMaterial
                color="#F5F5F4"
                emissive="#E7E5E4"
                emissiveIntensity={0.35}
                transparent
                opacity={0.55}
                depthWrite={false}
                roughness={0.85}
              />
            </mesh>
          ))}
        </group>

        {/* Floating Mini Thought-Orb (Thinking State) */}
        <mesh ref={thoughtOrbRef} position={[0.78, 1.15, 0.25]} visible={false}>
          <sphereGeometry args={[0.14, 16, 16]} />
          <meshStandardMaterial
            color="#FAF9F6"
            emissive="#38BDF8"
            emissiveIntensity={0.65}
            roughness={0.15}
          />
        </mesh>
      </group>
    </>
  );
}

export default function SoftBodyBlobRig(props) {
  useEffect(() => {
    const origWarn = console.warn;
    console.warn = (...args) => {
      if (
        typeof args[0] === "string" &&
        args[0].includes("THREE.Clock") &&
        args[0].includes("deprecated")
      ) {
        return;
      }
      origWarn.apply(console, args);
    };
    return () => {
      console.warn = origWarn;
    };
  }, []);

  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 3.65], fov: 38 }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ width: "100%", height: "100%", background: "transparent" }}
    >
      <SoftBodyRig {...props} />
    </Canvas>
  );
}
