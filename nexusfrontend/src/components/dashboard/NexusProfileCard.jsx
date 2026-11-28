"use client";

import React, { useRef, useState, useMemo, useCallback } from "react";
import Image from "next/image";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  AnimatePresence,
} from "framer-motion";
import {
  ShieldCheck,
  Camera,
  Share2,
  Download,
  Copy,
  Check,
  X,
  ExternalLink,
  Sparkles,
  FileText,
  Layers,
  MessageSquare,
  Shield,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "@/store";
import { InfoTooltip } from "@/components/ui/InfoTooltip";

/**
 * Supercell ID inspired Interactive 3D Membership Card with weighted, damped physics
 */
export default function NexusProfileCard({
  profile,
  onUploadAvatarClick,
  isUploadingAvatar = false,
}) {
  const cardRef = useRef(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Fallback defaults
  const name = profile?.name || "Researcher";
  const email = profile?.email || "user@nexusnode.ai";
  const roleTitle = profile?.roleTitle || "BSCS Final Year";
  const organization = profile?.organization || "Islamia University of Bahawalpur";
  const bio =
    profile?.bio ||
    profile?.ragPreferences?.customInstructions ||
    "Vector knowledge research & automated RAG grounding across academic literature.";
  const domainRole = profile?.ragPreferences?.domainRole || "Researcher";
  const groundingMode = profile?.ragPreferences?.citationGroundingMode || "Strict Grounded";
  const stats = useMemo(
    () => ({
      documentCount: profile?.metrics?.indexedPdfs ?? 12,
      chunkCount: profile?.metrics?.vectorChunks ?? 1420,
      conversationCount: profile?.metrics?.conversations ?? 48,
    }),
    [
      profile?.metrics?.indexedPdfs,
      profile?.metrics?.vectorChunks,
      profile?.metrics?.conversations,
    ]
  );

  const authQuota = useAuth((state) => state.quota);
  const quota = useMemo(
    () =>
      profile?.quota ||
      authQuota || {
        plan: "Standard Plan",
        resetDate: "Dec 1, 2026",
        tokens: { used: 42500, limit: 100000, percent: 43 },
        storage: { usedMB: 18.4, limitMB: 50.0, percent: 37 },
        documents: { used: 6, limit: 20, percent: 30 },
      },
    [profile?.quota, authQuota]
  );

  const storagePercent = quota.storage?.percent ?? 37;
  const tokensPercent = quota.tokens?.percent ?? 43;
  const overallUsagePercent = Math.max(storagePercent, tokensPercent);

  // 44px x 44px SVG ring geometry
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (overallUsagePercent / 100) * circumference;

  // Initials generation
  const initials = useMemo(() => {
    if (!name) return "NN";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [name]);

  // Framer Motion 60fps weighted physics (Supercell ID Low-Sensitivity)
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // Weighted, damped physics: stiffness 120, damping 26, mass 0.8
  const springConfig = { stiffness: 120, damping: 26, mass: 0.8 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  // Very low sensitivity: maximum tilt ±3.5deg
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [3.5, -3.5]);
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-3.5, 3.5]);

  // Specular sheen glare positions (0% to 100%)
  const glareX = useTransform(smoothX, [-0.5, 0.5], ["15%", "85%"]);
  const glareY = useTransform(smoothY, [-0.5, 0.5], ["15%", "85%"]);

  const handleMouseMove = useCallback((e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(normX);
    mouseY.set(normY);
  }, [mouseX, mouseY]);

  const handleMouseEnter = useCallback(() => setIsHovered(true), []);
  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    mouseX.set(0);
    mouseY.set(0);
  }, [mouseX, mouseY]);

  // Card Snapshot Summary Text Generator
  const shareableSummary = useMemo(() => {
    return `✦ NexusNode AI ID Card
Name: ${name}
Role: ${roleTitle} • ${organization}
Domain: ${domainRole} | Grounding: ${groundingMode}
Vault Metrics: ${stats.documentCount} PDFs Indexed • ${stats.chunkCount.toLocaleString()} Indexed Passages • ${stats.conversationCount} Chats
ID: @${email.split("@")[0]}`;
  }, [name, roleTitle, organization, domainRole, groundingMode, stats, email]);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(shareableSummary);
      setCopiedSummary(true);
      toast.success("Profile card summary copied to clipboard!");
      setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      toast.error("Failed to copy card summary");
    }
  };

  const handleCopyLink = async () => {
    try {
      const shareUrl = typeof window !== "undefined" ? window.location.href : "https://nexusnode.ai";
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      toast.success("Profile link copied!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  // Canvas PNG Card Generator (In-memory, 0 dependencies)
  const handleDownloadCardPng = async () => {
    setIsExporting(true);
    try {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      // High resolution render (2x retina scale)
      const width = 800;
      const height = 1000;
      canvas.width = width;
      canvas.height = height;

      // Card Background (Dark luxury card canvas)
      ctx.fillStyle = "#0D0D11";
      ctx.beginPath();
      ctx.roundRect(0, 0, width, height, 48);
      ctx.fill();

      // Top Header Gradient Banner
      const rootStyle = typeof window !== "undefined" ? getComputedStyle(document.documentElement) : null;
      const accent1 = rootStyle?.getPropertyValue("--color-accent")?.trim() || "#3B82F6";
      const accent2 = rootStyle?.getPropertyValue("--color-accent-secondary")?.trim() || "#38BDF8";
      const grad = ctx.createLinearGradient(0, 0, width, 320);
      grad.addColorStop(0, accent2);
      grad.addColorStop(1, accent1);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(24, 24, width - 48, 280, 36);
      ctx.fill();

      // Banner Watermark Text
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText("NEXUSNODE ID", 56, 76);

      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.font = "bold 18px monospace";
      ctx.fillText("VERIFIED MEMBERSHIP", width - 280, 76);

      // Avatar circle background
      ctx.fillStyle = "#18181C";
      ctx.beginPath();
      ctx.arc(120, 320, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#0D0D11";
      ctx.stroke();

      // Avatar Initials
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 44px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(initials, 120, 320);

      // Role pill
      ctx.textAlign = "right";
      ctx.fillStyle = "#18181C";
      ctx.beginPath();
      ctx.roundRect(width - 260, 320, 204, 46, 23);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#E11D48";
      ctx.beginPath();
      ctx.arc(width - 236, 343, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#F8FAFC";
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(domainRole, width - 150, 343);

      // Identity Details
      ctx.textAlign = "left";
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 42px sans-serif";
      ctx.fillText(name, 56, 440);

      ctx.fillStyle = "#E11D48";
      ctx.font = "600 22px sans-serif";
      ctx.fillText(`${roleTitle} • ${organization}`, 56, 480);

      ctx.fillStyle = "#94A3B8";
      ctx.font = "normal 19px sans-serif";
      ctx.fillText(bio.slice(0, 72) + (bio.length > 72 ? "..." : ""), 56, 520);

      // Stats Box
      ctx.fillStyle = "#16161B";
      ctx.beginPath();
      ctx.roundRect(56, 570, width - 112, 160, 24);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Col 1: Indexed Documents
      ctx.textAlign = "center";
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 38px monospace";
      ctx.fillText(String(stats.documentCount), 180, 635);
      ctx.fillStyle = "#94A3B8";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("DOCUMENTS", 180, 680);

      // Col 2: Indexed Passages
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 38px monospace";
      ctx.fillText(stats.chunkCount.toLocaleString(), 400, 635);
      ctx.fillStyle = "#94A3B8";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("PASSAGES", 400, 680);

      // Col 3: Chats
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 38px monospace";
      ctx.fillText(String(stats.conversationCount), 620, 635);
      ctx.fillStyle = "#94A3B8";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("CHATS", 620, 680);

      // Footer
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
      ctx.font = "500 18px monospace";
      ctx.fillText(`@${email.split("@")[0]} • NexusNode Sovereign Vector Vault`, 56, 880);

      ctx.textAlign = "right";
      ctx.fillStyle = "#E11D48";
      ctx.font = "bold 20px monospace";
      ctx.fillText("NEXUSNODE.AI", width - 56, 880);

      // Trigger download
      const pngUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = `nexusnode-id-${email.split("@")[0]}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("NexusNode ID card exported as PNG!");
    } catch (err) {
      console.error("Export PNG error:", err);
      toast.error("Failed to generate card image");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      {/* 3D TILT CARD WRAPPER */}
      <div
        className="w-full flex justify-center py-2"
        style={{ perspective: 1100 }}
      >
        <motion.div
          ref={cardRef}
          onMouseMove={handleMouseMove}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          style={{
            rotateX,
            rotateY,
            transformStyle: "preserve-3d",
            willChange: "transform",
          }}
          className="relative w-full max-w-[370px] rounded-[28px] p-3 liquid-glass-stage shadow-xl overflow-hidden select-none transition-shadow duration-300 hover:shadow-2xl"
        >
          {/* ========================================================= */}
          {/* 1. TOP BANNER GRADIENT MESH                               */}
          {/* ========================================================= */}
          <div
            style={{
              background:
                "linear-gradient(135deg, var(--color-accent-secondary), var(--color-accent))",
            }}
            className="relative h-32 w-full rounded-[20px] overflow-hidden p-3.5 flex flex-col justify-between shadow-inner"
          >
            {/* Subtle Geometric Mesh Contour Lines */}
            <svg
              className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
              viewBox="0 0 400 160"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M-50 40C50 120 180 -20 280 60C380 140 450 40 500 80"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d="M-40 90C70 160 160 30 260 110C360 190 440 90 490 120"
                stroke="white"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeDasharray="4 6"
              />
              <circle cx="310" cy="40" r="38" stroke="white" strokeWidth="1.5" />
            </svg>

            {/* Top Bar Header inside Banner */}
            <div className="relative z-10 flex items-center justify-between">
              <span className="font-mono text-[10px] font-extrabold tracking-wider text-white/95 uppercase bg-black/25 backdrop-blur-xs px-2.5 py-1 rounded-full border border-white/20 shadow-xs">
                NexusNode ID
              </span>

              {/* Corner Circular Capacity Ring & Status */}
              <div className="flex items-center gap-1.5">
                <div className="hidden xs:flex items-center gap-1 bg-black/30 backdrop-blur-xs px-2 py-0.5 rounded-full border border-white/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-mono text-[9px] font-bold text-white tracking-wide">
                    Verified
                  </span>
                </div>

                {/* 44px x 44px SVG Circular Progress Ring */}
                <div
                  className="relative w-[44px] h-[44px] flex items-center justify-center shrink-0"
                  title={`${quota.plan || "Standard Plan"} Account Capacity: ${overallUsagePercent}%`}
                >
                  <svg
                    width="44"
                    height="44"
                    viewBox="0 0 44 44"
                    className="w-[44px] h-[44px] -rotate-90 drop-shadow-xs"
                  >
                    <circle
                      cx="22"
                      cy="22"
                      r={radius}
                      stroke="rgba(255, 255, 255, 0.22)"
                      strokeWidth="3.2"
                      fill="rgba(0, 0, 0, 0.25)"
                    />
                    <circle
                      cx="22"
                      cy="22"
                      r={radius}
                      stroke="white"
                      strokeWidth="3.2"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      fill="transparent"
                      className="transition-all duration-500 ease-out"
                    />
                  </svg>
                  <span className="absolute font-mono text-[11px] font-bold text-white tabular-nums drop-shadow-xs pointer-events-none">
                    {overallUsagePercent}%
                  </span>

                  {/* Hover/Focus InfoTooltip on Corner Ring */}
                  <div className="absolute -top-1 -right-1 z-20">
                    <InfoTooltip
                      text={`${quota.plan || "Standard Plan"} • Cloud Storage: ${quota.storage?.usedMB ?? 18.4} MB / ${quota.storage?.limitMB ?? 50} MB (${storagePercent}%) • AI Tokens: ${((quota.tokens?.used ?? 42500) / 1000).toFixed(1)}k / ${((quota.tokens?.limit ?? 100000) / 1000).toFixed(0)}k (${tokensPercent}%)`}
                      side="bottom"
                      className="!ml-0 text-white/80 hover:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Metallic Watermark Pattern */}
            <div className="relative z-10 flex items-center justify-between text-white/80 font-mono text-[9px]">
              <span>SOVEREIGN VAULT</span>
              <span>2026 EDITION</span>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 2. OVERLAPPING AVATAR & ROLE PILL ROW                     */}
          {/* ========================================================= */}
          <div className="-mt-10 px-3 flex items-end justify-between relative z-10">
            {/* 76px Circular Avatar with Ring */}
            <div className="relative group shrink-0">
              <div className="relative w-[76px] h-[76px] rounded-full ring-4 ring-surface shadow-md overflow-hidden bg-accent-soft border border-border-subtle flex items-center justify-center text-accent">
                {profile?.avatarUrl ? (
                  <Image
                    src={profile.avatarUrl}
                    alt={name}
                    fill
                    sizes="76px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <span className="text-xl font-black font-sans text-text-primary tracking-tight">
                    {initials}
                  </span>
                )}

                {/* Upload Overlay on Hover */}
                {onUploadAvatarClick && (
                  <button
                    type="button"
                    onClick={onUploadAvatarClick}
                    disabled={isUploadingAvatar}
                    className="absolute inset-0 bg-black/45 backdrop-blur-2xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
                    title="Change profile avatar"
                    aria-label="Change profile avatar"
                  >
                    {isUploadingAvatar ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Camera size={16} />
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Floating Right-Aligned Domain Role Badge */}
            <div className="rounded-full liquid-glass-card px-3.5 py-1.5 shadow-xs flex items-center gap-1.5 mb-1">
              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
              <span className="text-xs font-bold text-text-primary tracking-tight">
                {domainRole}
              </span>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 3. IDENTITY & BIO BLOCK                                   */}
          {/* ========================================================= */}
          <div className="px-3 pt-3.5 space-y-1">
            <h3 className="text-xl font-bold tracking-tight text-text-primary leading-tight truncate">
              {name}
            </h3>
            <p className="text-xs font-semibold text-accent truncate">
              {roleTitle} • {organization}
            </p>
            <p className="text-xs text-text-secondary leading-relaxed pt-1.5 line-clamp-2">
              {bio}
            </p>
          </div>

          {/* ========================================================= */}
          {/* 4. 3-COLUMN ACCOUNT STATS PILL BOX                        */}
          {/* ========================================================= */}
          <div className="mx-1 mt-4.5 rounded-2xl liquid-glass-card py-3 px-2 grid grid-cols-3 divide-x divide-border-subtle text-center shadow-xs">
            {/* Stat 1: Documents */}
            <div className="px-1">
              <p className="font-mono text-sm sm:text-base font-bold text-text-primary tabular-nums leading-none">
                {stats.documentCount}
              </p>
              <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mt-1 truncate">
                Documents
              </p>
            </div>

            {/* Stat 2: Indexed Passages */}
            <div className="px-1">
              <p className="font-mono text-sm sm:text-base font-bold text-text-primary tabular-nums leading-none truncate">
                {stats.chunkCount >= 1000
                  ? `${(stats.chunkCount / 1000).toFixed(1)}k`
                  : stats.chunkCount}
              </p>
              <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mt-1 truncate">
                Passages
              </p>
            </div>

            {/* Stat 3: Chats */}
            <div className="px-1">
              <p className="font-mono text-sm sm:text-base font-bold text-text-primary tabular-nums leading-none truncate">
                {stats.conversationCount}
              </p>
              <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mt-1 truncate">
                Chats
              </p>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 5. BOTTOM ACTION BAR                                      */}
          {/* ========================================================= */}
          <div className="px-1 pt-4 pb-1 flex items-center gap-2">
            {/* Primary Share Button */}
            <button
              type="button"
              onClick={() => setIsShareModalOpen(true)}
              className="flex-1 h-11 rounded-full bg-accent text-accent-fg font-bold text-xs sm:text-sm active:scale-[0.98] transition-transform duration-100 ease-out cursor-pointer flex items-center justify-center gap-2 shadow-md hover:opacity-95"
            >
              <Share2 size={14} />
              <span>Share Profile Card</span>
            </button>

            {/* Secondary PNG Download Button */}
            <button
              type="button"
              onClick={handleDownloadCardPng}
              disabled={isExporting}
              className="w-11 h-11 rounded-2xl liquid-glass-button flex items-center justify-center text-text-primary active:scale-[0.97] transition-all cursor-pointer shadow-xs disabled:opacity-50"
              title="Download Card PNG image"
              aria-label="Download Card PNG image"
            >
              {isExporting ? (
                <Loader2 size={15} className="animate-spin text-accent" />
              ) : (
                <Download size={15} />
              )}
            </button>
          </div>

          {/* ========================================================= */}
          {/* 6. SPECULAR FOIL GLARE OVERLAY (Subtle Supercell Foil)    */}
          {/* ========================================================= */}
          <motion.div
            style={{
              background: useTransform(
                [glareX, glareY],
                ([gx, gy]) =>
                  `radial-gradient(circle 280px at ${gx} ${gy}, rgba(255,255,255,0.18), transparent 70%)`
              ),
              opacity: isHovered ? 1 : 0,
            }}
            transition={{ duration: 0.25 }}
            className="absolute inset-0 pointer-events-none rounded-[28px] overflow-hidden"
          />
        </motion.div>
      </div>

      {/* ========================================================= */}
      {/* 7. SHARE PROFILE CARD MODAL DIALOG                        */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isShareModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/60 backdrop-blur-xs select-none"
            onClick={() => setIsShareModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-surface border border-border-subtle rounded-2xl p-5 shadow-2xl space-y-4"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-accent-soft border border-accent/20 text-accent flex items-center justify-center">
                    <Share2 size={14} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-text-primary">
                      Share NexusNode ID
                    </h4>
                    <p className="text-[10px] text-text-muted">
                      Verified member badge and research telemetry
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(false)}
                  className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-xl transition-colors cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Formatted Text Preview */}
              <div className="p-3 bg-surface-elevated rounded-xl border border-border-subtle font-mono text-[11px] text-text-secondary leading-relaxed whitespace-pre-wrap select-text">
                {shareableSummary}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="flex-1 h-10 rounded-xl bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer shadow-xs"
                >
                  {copiedSummary ? (
                    <>
                      <Check size={14} />
                      <span>Copied Summary!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      <span>Copy Card Summary</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCardPng}
                  disabled={isExporting}
                  className="h-10 px-4 rounded-xl bg-surface hover:bg-surface-elevated border border-border-subtle text-text-primary font-semibold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  {isExporting ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Download size={13} />
                  )}
                  <span>Export PNG</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
