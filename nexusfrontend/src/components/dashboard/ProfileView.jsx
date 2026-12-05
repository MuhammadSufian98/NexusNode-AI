"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  Camera,
  Trash2,
  Mail,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Lock,
  Eye,
  EyeOff,
  Save,
  Check,
  AlertCircle,
  FileText,
  Layers,
  MessageSquare,
  Building,
  GraduationCap,
  KeyRound,
  ShieldAlert,
  Loader2,
  Sliders,
  Shield,
  FileSignature,
} from "lucide-react";
import toast from "react-hot-toast";
import { profileApi } from "@/services/profileApi";
import { useAuth } from "@/store/authStore";
import NexusProfileCard from "@/components/dashboard/NexusProfileCard";
import InfoTooltip from "@/components/ui/InfoTooltip";
import ProfilePersonalizationModal from "@/components/dashboard/ProfilePersonalizationModal";

export const PROFESSIONS = [
  {
    id: "student",
    label: "Student",
    affiliationLabel: "College / University",
    affiliationPlaceholder: "e.g., The Islamia University of Bahawalpur",
    secondaryLabel: "Degree / Major",
    secondaryPlaceholder: "e.g., BS Computer Science",
  },
  {
    id: "researcher",
    label: "Researcher / Academic",
    affiliationLabel: "Research Institute / Lab",
    affiliationPlaceholder: "e.g., National Center for AI",
    secondaryLabel: "Research Field",
    secondaryPlaceholder: "e.g., Natural Language Processing",
  },
  {
    id: "engineer",
    label: "Software Engineer / Developer",
    affiliationLabel: "Company / Organization",
    affiliationPlaceholder: "e.g., Scool.AI / GIS System",
    secondaryLabel: "Job Title",
    secondaryPlaceholder: "e.g., Full-Stack Developer",
  },
  {
    id: "business",
    label: "Business / Legal / Finance",
    affiliationLabel: "Company / Firm",
    affiliationPlaceholder: "e.g., Apex Advisory Group",
    secondaryLabel: "Department / Title",
    secondaryPlaceholder: "e.g., Financial Analyst",
  },
  {
    id: "general",
    label: "Personal / Other",
    affiliationLabel: "Organization (Optional)",
    affiliationPlaceholder: "e.g., Independent Learner",
    secondaryLabel: "Headline",
    secondaryPlaceholder: "e.g., Lifelong Reader",
  },
];

const RESPONSE_FORMATS = [
  "Detailed Academic",
  "Concise Bullet Points",
  "Executive Summary",
  "Step-by-Step Breakdown",
];

export function ProfileView() {
  const { user: authUser, hydrateSession } = useAuth();

  // Profile Identity & Workspace State
  const [profileData, setProfileData] = useState({
    name: "",
    email: "",
    avatarUrl: "",
    avatar: "",
    roleTitle: "BSCS Final Year Student",
    organization: "Islamia University of Bahawalpur",
    bio: "Vector knowledge research & automated RAG grounding across academic literature.",
    isVerified: true,
    clearance: "Lvl 4",
    metrics: {
      indexedPdfs: 0,
      vectorChunks: 0,
      conversations: 0,
    },
    ragPreferences: {
      domainRole: "Student / Researcher",
      defaultResponseFormat: "Detailed Academic",
      citationGroundingMode: "Strict Grounded",
      piiRedactionEnabled: true,
      customInstructions: "",
    },
  });

  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Security & Change Password State
  const [passwordState, setPasswordState] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState(null);
  const [isPersonalizationOpen, setIsPersonalizationOpen] = useState(false);

  const fileInputRef = useRef(null);

  // Dynamic Profession Configuration
  const currentProfession = useMemo(() => {
    const role = (profileData.ragPreferences?.domainRole || "student").toLowerCase();
    return (
      PROFESSIONS.find(
        (p) =>
          p.id === role ||
          p.label.toLowerCase() === role ||
          role.includes(p.id)
      ) || PROFESSIONS[0]
    );
  }, [profileData.ragPreferences?.domainRole]);

  // Fetch complete profile on mount
  useEffect(() => {
    let isCancelled = false;

    profileApi
      .getProfile()
      .then((data) => {
        if (!isCancelled && data) {
          setProfileData((prev) => ({
            ...prev,
            name: data.full_name || authUser?.full_name || prev.name,
            email: data.email || authUser?.email || prev.email,
            avatarUrl:
              data.avatarUrl ||
              data.avatar ||
              authUser?.avatarUrl ||
              authUser?.avatar ||
              prev.avatarUrl,
            avatar: data.avatar || "",
            roleTitle: data.roleTitle || prev.roleTitle,
            organization: data.organization || prev.organization,
            bio: data.bio || prev.bio,
            isVerified: Boolean(data.isVerified ?? authUser?.isVerified ?? true),
            clearance: data.clearance || prev.clearance,
            metrics: {
              indexedPdfs: data.metrics?.indexedPdfs ?? 0,
              vectorChunks: data.metrics?.vectorChunks ?? 0,
              conversations: data.metrics?.conversations ?? 0,
            },
            ragPreferences: {
              domainRole:
                data.ragPreferences?.domainRole || prev.ragPreferences.domainRole,
              defaultResponseFormat:
                data.ragPreferences?.defaultResponseFormat ||
                prev.ragPreferences.defaultResponseFormat,
              citationGroundingMode:
                data.ragPreferences?.citationGroundingMode ||
                prev.ragPreferences.citationGroundingMode,
              piiRedactionEnabled:
                data.ragPreferences?.piiRedactionEnabled ??
                prev.ragPreferences.piiRedactionEnabled,
              customInstructions:
                data.ragPreferences?.customInstructions || "",
            },
          }));
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.warn("[ProfileView] Using local session fallback:", err);
          if (authUser) {
            setProfileData((prev) => ({
              ...prev,
              name: authUser.full_name || prev.name,
              email: authUser.email || prev.email,
              avatarUrl: authUser.avatarUrl || authUser.avatar || prev.avatarUrl,
              isVerified: Boolean(authUser.isVerified ?? true),
            }));
          }
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoadingProfile(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [authUser]);

  // Avatar Upload Handler
  const handleAvatarSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Avatar image must be smaller than 2MB");
      return;
    }

    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Avatar must be a PNG, JPG, or WEBP image");
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const res = await profileApi.uploadAvatar(file);
      const newUrl =
        res?.user?.avatarUrl || res?.user?.avatar || URL.createObjectURL(file);
      setProfileData((prev) => ({
        ...prev,
        avatarUrl: newUrl,
        avatar: res?.user?.avatar || prev.avatar,
      }));
      toast.success("Avatar updated successfully!");
      if (hydrateSession) hydrateSession();
    } catch (err) {
      toast.error(err?.message || "Failed to upload avatar");
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = "";
    }
  };

  // Profile & RAG Preferences Save
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSavingProfile(true);

    try {
      const payload = {
        full_name: profileData.name.trim(),
        roleTitle: profileData.roleTitle.trim(),
        organization: profileData.organization.trim(),
        bio: profileData.bio.trim(),
        ragPreferences: profileData.ragPreferences,
      };

      await profileApi.updateProfile(payload);
      toast.success("Profile & RAG preferences saved!");
      if (hydrateSession) hydrateSession();
    } catch (err) {
      toast.error(err?.message || "Failed to save profile changes");
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Password Strength Evaluator
  const passwordStrength = useMemo(() => {
    const p = passwordState.newPassword;
    if (!p) return { score: 0, label: "Empty", color: "bg-border-subtle" };
    if (p.length < 8)
      return { score: 1, label: "Weak (min 8 chars)", color: "bg-rose-500" };

    const hasUpper = /[A-Z]/.test(p);
    const hasLower = /[a-z]/.test(p);
    const hasNum = /\d/.test(p);
    const hasSpecial = /[^A-Za-z0-9]/.test(p);

    const variety = [hasUpper, hasLower, hasNum, hasSpecial].filter(
      Boolean
    ).length;
    if (p.length >= 10 && variety >= 3) {
      return { score: 3, label: "Strong", color: "bg-emerald-500" };
    }
    if (p.length >= 8 && variety >= 2) {
      return { score: 2, label: "Fair", color: "bg-amber-500" };
    }
    return { score: 1, label: "Weak", color: "bg-rose-500" };
  }, [passwordState.newPassword]);

  // Change Password Submission
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordFeedback(null);

    const { currentPassword, newPassword, confirmPassword } = passwordState;

    if (!currentPassword) {
      setPasswordFeedback({
        type: "error",
        message: "Please enter your current password.",
      });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: "error",
        message: "New password must be at least 8 characters.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: "New passwords do not match.",
      });
      return;
    }

    setIsSubmittingPassword(true);
    try {
      await profileApi.changePassword({ currentPassword, newPassword });
      setPasswordFeedback({
        type: "success",
        message: "Password changed successfully! Keep your credentials safe.",
      });
      setPasswordState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      toast.success("Security credentials updated!");
    } catch (err) {
      setPasswordFeedback({
        type: "error",
        message:
          err?.message || "Incorrect current password or server rejection.",
      });
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  return (
    <div
      className="w-full h-full min-h-0 flex flex-col bg-canvas select-none px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-6 overflow-y-auto overscroll-contain custom-scrollbar"
      data-lenis-prevent
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        className="hidden"
        onChange={handleAvatarSelect}
      />

      {/* SYMMETRICAL 2-COLUMN PROFILE WORKSPACE */}
      <div className="max-w-6xl mx-auto w-full">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* ========================================================= */}
          {/* LEFT COLUMN: INTERACTIVE 3D NEXUSNODE ID CARD              */}
          {/* ========================================================= */}
          <div className="w-full lg:w-[380px] shrink-0 flex flex-col items-center sticky lg:top-0">
            <NexusProfileCard
              profile={profileData}
              onUploadAvatarClick={() => fileInputRef.current?.click()}
              isUploadingAvatar={isUploadingAvatar}
            />

            <div className="mt-3 text-center space-y-0.5">
              <p className="font-mono text-[11px] font-bold text-text-muted">
                @{profileData.email?.split("@")[0] || "researcher"} • Vault ID
                #7104
              </p>
              <p className="text-[10px] text-text-muted">
                Hover to tilt membership card • 60fps weighted physics
              </p>
            </div>
          </div>

          {/* ========================================================= */}
          {/* RIGHT COLUMN: INTERACTIVE FORMS & CONTROLS                */}
          {/* ========================================================= */}
          <div className="flex-1 w-full space-y-6 min-w-0">
            {/* ----------------------------------------------------- */}
            {/* 0. PLAN TIER & LIVE LIMITS BREAKDOWN                  */}
            {/* ----------------------------------------------------- */}
            <div className="bg-surface border border-border-subtle rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-text-primary tracking-tight">
                      Plan &amp; Quota Limits
                    </h3>
                    <span className="font-mono text-[10px] font-bold uppercase text-accent bg-accent-soft border border-accent/30 px-2.5 py-0.5 rounded-full">
                      {authUser?.planTier || "free"}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted">
                    Live entitlements synced from your account profile.
                  </p>
                </div>
                {typeof authUser?.tokensUsedToday === "number" && (
                  <span className="font-mono text-[11px] text-text-secondary tabular-nums">
                    Used today:{" "}
                    <strong className="text-text-primary">
                      {authUser.tokensUsedToday.toLocaleString()}
                    </strong>
                    {authUser?.planTier === "unlimited"
                      ? " (Unlimited)"
                      : authUser?.limits?.dailyTokenLimit
                      ? ` / ${authUser.limits.dailyTokenLimit.toLocaleString()}`
                      : ""}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  {
                    label: "Daily Tokens",
                    value:
                      authUser?.planTier === "unlimited"
                        ? "Unlimited"
                        : authUser?.limits?.dailyTokenLimit !== undefined
                        ? Number(authUser.limits.dailyTokenLimit).toLocaleString()
                        : "—",
                  },
                  {
                    label: "Max Documents",
                    value:
                      authUser?.limits?.maxDocuments !== undefined
                        ? authUser.limits.maxDocuments
                        : "—",
                  },
                  {
                    label: "Max File Size",
                    value:
                      authUser?.limits?.maxDocumentSizeMb !== undefined
                        ? `${authUser.limits.maxDocumentSizeMb} MB`
                        : "—",
                  },
                  {
                    label: "Document Groups",
                    value:
                      authUser?.limits?.maxDocumentGroups !== undefined
                        ? authUser.limits.maxDocumentGroups
                        : "—",
                  },
                  {
                    label: "Daily Web Searches",
                    value:
                      authUser?.limits?.maxDailyWebSearches !== undefined
                        ? authUser.limits.maxDailyWebSearches
                        : "—",
                  },
                  {
                    label: "Msgs / Conversation",
                    value:
                      authUser?.limits?.maxMessagesPerConversation !== undefined
                        ? authUser.limits.maxMessagesPerConversation
                        : "—",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-3 rounded-xl bg-surface-elevated/70 border border-border-subtle space-y-1"
                  >
                    <p className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                      {item.label}
                    </p>
                    <p className="font-mono text-sm font-bold text-text-primary tabular-nums">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>

              {authUser?.features && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {[
                    { key: "allowWebFallback", label: "Web Research Fallback" },
                    { key: "allowMultiPdfGroups", label: "Multi-PDF Groups" },
                    { key: "allowExport", label: "Chat Export" },
                  ].map((feat) => {
                    const enabled = authUser.features?.[feat.key] !== false;
                    return (
                      <span
                        key={feat.key}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                          enabled
                            ? "bg-accent/10 border-accent/25 text-accent"
                            : "bg-surface-elevated border-border-subtle text-text-muted"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            enabled ? "bg-accent" : "bg-text-muted/50"
                          }`}
                        />
                        <span>{feat.label}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ----------------------------------------------------- */}
            {/* 1. EDIT IDENTITY & RAG PERSONA CARD                   */}
            {/* ----------------------------------------------------- */}
            <form
              onSubmit={handleSaveProfile}
              className="bg-surface border border-border-subtle rounded-xl p-5 sm:p-6 shadow-xs space-y-5 transition-[transform,opacity,colors] duration-200"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-border-subtle pb-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-text-primary tracking-tight">
                      Identity & RAG Grounding Persona
                    </h3>
                    <span className="font-mono text-[9px] font-bold text-accent bg-accent-soft border border-accent/30 px-2 py-0.5 rounded-full">
                      Live Sync
                    </span>
                  </div>
                  <p className="text-xs text-text-muted">
                    Edits immediately reflect on your NexusNode ID card.
                  </p>
                </div>
                <Sliders
                  size={16}
                  className="text-text-muted shrink-0 hidden sm:block"
                />
              </div>

              {/* 2-Column Grid of Form Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <User size={13} className="text-text-muted" />
                    <span>Full Name</span>
                  </label>
                  <input
                    type="text"
                    value={profileData.name}
                    onChange={(e) =>
                      setProfileData({ ...profileData, name: e.target.value })
                    }
                    placeholder="e.g. Muhammad Bilal"
                    className="w-full bg-surface-elevated border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft transition-all"
                    required
                  />
                </div>

                {/* Primary Email */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <Mail size={13} className="text-text-muted" />
                    <span>Email (Verified Vault ID)</span>
                  </label>
                  <input
                    type="email"
                    disabled
                    value={profileData.email}
                    className="w-full bg-surface-elevated/60 border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-mono font-medium text-text-muted cursor-not-allowed opacity-80"
                  />
                </div>

                {/* Profession / Role Selector */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center">
                    <GraduationCap size={13} className="text-text-muted mr-1.5" />
                    <span>Profession / Role</span>
                    <InfoTooltip text="Tailors default vocabulary, depth, and citation style to match how you work." />
                  </label>
                  <select
                    value={currentProfession.id}
                    onChange={(e) => {
                      const selected = PROFESSIONS.find((p) => p.id === e.target.value) || PROFESSIONS[0];
                      setProfileData({
                        ...profileData,
                        ragPreferences: {
                          ...profileData.ragPreferences,
                          domainRole: selected.label,
                        },
                      });
                    }}
                    className="w-full bg-surface-elevated border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent cursor-pointer"
                  >
                    {PROFESSIONS.map((prof) => (
                      <option
                        key={prof.id}
                        value={prof.id}
                        className="bg-surface text-text-primary"
                      >
                        {prof.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Dynamic Secondary Role Field */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <Sparkles size={13} className="text-text-muted" />
                    <span>{currentProfession.secondaryLabel}</span>
                  </label>
                  <input
                    type="text"
                    value={profileData.roleTitle}
                    onChange={(e) =>
                      setProfileData({
                        ...profileData,
                        roleTitle: e.target.value,
                      })
                    }
                    placeholder={currentProfession.secondaryPlaceholder}
                    className="w-full bg-surface-elevated border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft transition-all"
                  />
                </div>

                {/* Dynamic Affiliation Field */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <Building size={13} className="text-text-muted" />
                    <span>{currentProfession.affiliationLabel}</span>
                  </label>
                  <input
                    type="text"
                    value={profileData.organization}
                    onChange={(e) =>
                      setProfileData({
                        ...profileData,
                        organization: e.target.value,
                      })
                    }
                    placeholder={currentProfession.affiliationPlaceholder}
                    className="w-full bg-surface-elevated border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft transition-all"
                  />
                </div>

                {/* Bio & Research Focus */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <FileSignature size={13} className="text-text-muted" />
                    <span>Card Bio & Research Focus</span>
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={profileData.bio}
                    onChange={(e) =>
                      setProfileData({ ...profileData, bio: e.target.value })
                    }
                    placeholder="Short research focus shown on profile card"
                    className="w-full bg-surface-elevated border border-border-subtle rounded-xl px-3.5 py-2.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft transition-all"
                  />
                </div>

                {/* Answer Mode (Citation Grounding) */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center">
                    <span>Answer Mode</span>
                    <InfoTooltip text="'Strict' only answers using exact facts from your PDFs. 'Smart Summary' connects ideas across pages while still citing sources." />
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-elevated border border-border-subtle rounded-xl">
                    <button
                      type="button"
                      onClick={() =>
                        setProfileData({
                          ...profileData,
                          ragPreferences: {
                            ...profileData.ragPreferences,
                            citationGroundingMode: "Strict Grounded",
                          },
                        })
                      }
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer text-center active:scale-[0.98] ${
                        profileData.ragPreferences.citationGroundingMode ===
                        "Strict Grounded"
                          ? "bg-surface text-accent border border-border-subtle shadow-xs"
                          : "text-text-muted hover:text-text-primary"
                      }`}
                    >
                      Strict Document Only
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setProfileData({
                          ...profileData,
                          ragPreferences: {
                            ...profileData.ragPreferences,
                            citationGroundingMode: "Grounded + Analytical",
                          },
                        })
                      }
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer text-center active:scale-[0.98] ${
                        profileData.ragPreferences.citationGroundingMode ===
                        "Grounded + Analytical"
                          ? "bg-surface text-accent border border-border-subtle shadow-xs"
                          : "text-text-muted hover:text-text-primary"
                      }`}
                    >
                      Smart Summary
                    </button>
                  </div>
                </div>

                {/* Automatic Privacy Shield Toggle */}
                <div className="space-y-1.5 flex flex-col justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center">
                    <span>Privacy Shield</span>
                    <InfoTooltip text="Automatically hides emails, phone numbers, and ID numbers before sending text to the AI." />
                    <span className="text-[9px] font-mono text-emerald-500 ml-auto font-bold">
                      Active
                    </span>
                  </label>
                  <div className="h-full flex items-center justify-between p-2.5 bg-surface-elevated border border-border-subtle rounded-xl gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-text-primary truncate">
                        Auto-Mask Personal Info
                      </p>
                      <p className="text-[10px] text-text-muted leading-tight truncate">
                        Redacts sensitive emails & IDs before inference.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setProfileData({
                          ...profileData,
                          ragPreferences: {
                            ...profileData.ragPreferences,
                            piiRedactionEnabled:
                              !profileData.ragPreferences.piiRedactionEnabled,
                          },
                        })
                      }
                      className={`relative w-10 h-5.5 rounded-full transition-colors duration-200 cursor-pointer shrink-0 focus:outline-none ${
                        profileData.ragPreferences.piiRedactionEnabled
                          ? "bg-accent"
                          : "bg-surface border border-border-subtle"
                      }`}
                    >
                      <span
                        className={`inline-block w-4 h-4 rounded-full bg-white transition-transform duration-200 shadow-xs ${
                          profileData.ragPreferences.piiRedactionEnabled
                            ? "translate-x-5"
                            : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Custom Instructions */}
                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center">
                      <Sparkles size={13} className="text-accent mr-1.5" />
                      <span>Custom Formatting & Tone Instructions</span>
                      <InfoTooltip text="Guide the AI's tone, preferred structure, or language." />
                    </label>
                    <span className="font-mono text-[10px] text-text-muted">
                      {profileData.ragPreferences.customInstructions.length}/400
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={profileData.ragPreferences.customInstructions}
                    onChange={(e) =>
                      setProfileData({
                        ...profileData,
                        ragPreferences: {
                          ...profileData.ragPreferences,
                          customInstructions: e.target.value,
                        },
                      })
                    }
                    placeholder="e.g. Use LaTeX for mathematical formulas. Prefer bulleted executive takeaways."
                    className="w-full bg-surface-elevated border border-border-subtle rounded-xl p-3 text-xs font-mono text-text-primary placeholder:text-text-muted/60 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft transition-all custom-scrollbar"
                  />
                </div>
              </div>

              {/* Save Button */}
              <div className="pt-2 border-t border-border-subtle flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="flex items-center gap-2 px-6 py-2.5 bg-accent text-accent-fg text-xs font-bold rounded-full active:scale-[0.98] transition-all cursor-pointer shadow-md hover:opacity-95 disabled:opacity-50"
                >
                  {isSavingProfile ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Saving Profile...</span>
                    </>
                  ) : (
                    <>
                      <Save size={14} />
                      <span>Save Profile & Preferences</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* ----------------------------------------------------- */}
            {/* 2. ACCOUNT SECURITY & CHANGE PASSWORD CARD            */}
            {/* ----------------------------------------------------- */}
            <form
              onSubmit={handleChangePassword}
              className="bg-surface border border-border-subtle rounded-xl p-5 sm:p-6 shadow-xs space-y-4 transition-[transform,opacity,colors] duration-200"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-border-subtle pb-3.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-text-primary tracking-tight">
                      Account Security & Password Rotation
                    </h3>
                    <span className="font-mono text-[9px] font-bold text-emerald-500 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                      Bcrypt Encrypted
                    </span>
                  </div>
                  <p className="text-xs text-text-muted">
                    Update your authorization credentials.
                  </p>
                </div>
                <KeyRound
                  size={16}
                  className="text-text-muted shrink-0 hidden sm:block"
                />
              </div>

              {/* Inline Feedback Banner */}
              {passwordFeedback && (
                <div
                  className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold ${
                    passwordFeedback.type === "success"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-500"
                  }`}
                >
                  {passwordFeedback.type === "success" ? (
                    <CheckCircle2 size={15} className="shrink-0" />
                  ) : (
                    <AlertCircle size={15} className="shrink-0" />
                  )}
                  <span>{passwordFeedback.message}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* Current Password */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <Lock size={13} className="text-text-muted" />
                    <span>Current Password</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPassword ? "text" : "password"}
                      value={passwordState.currentPassword}
                      onChange={(e) =>
                        setPasswordState({
                          ...passwordState,
                          currentPassword: e.target.value,
                        })
                      }
                      placeholder="••••••••"
                      className="w-full bg-surface-elevated border border-border-subtle rounded-xl pl-3.5 pr-8 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-colors"
                      required
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowCurrentPassword(!showCurrentPassword)
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showCurrentPassword ? (
                        <EyeOff size={13} />
                      ) : (
                        <Eye size={13} />
                      )}
                    </button>
                  </div>
                </div>

                {/* New Password */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center justify-between">
                    <span>New Password</span>
                    {passwordState.newPassword && (
                      <span className="font-mono text-[9px] lowercase text-text-muted">
                        {passwordStrength.label}
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      value={passwordState.newPassword}
                      onChange={(e) =>
                        setPasswordState({
                          ...passwordState,
                          newPassword: e.target.value,
                        })
                      }
                      placeholder="Min 8 characters"
                      className="w-full bg-surface-elevated border border-border-subtle rounded-xl pl-3.5 pr-8 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-colors"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showNewPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>

                  {/* Password Strength Meter */}
                  {passwordState.newPassword && (
                    <div className="flex gap-1 pt-0.5">
                      <div
                        className={`h-1 flex-1 rounded-full transition-colors duration-200 ${
                          passwordStrength.score >= 1
                            ? passwordStrength.color
                            : "bg-border-subtle"
                        }`}
                      />
                      <div
                        className={`h-1 flex-1 rounded-full transition-colors duration-200 ${
                          passwordStrength.score >= 2
                            ? passwordStrength.color
                            : "bg-border-subtle"
                        }`}
                      />
                      <div
                        className={`h-1 flex-1 rounded-full transition-colors duration-200 ${
                          passwordStrength.score >= 3
                            ? passwordStrength.color
                            : "bg-border-subtle"
                        }`}
                      />
                    </div>
                  )}
                </div>

                {/* Confirm Password */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center justify-between">
                    <span>Confirm Password</span>
                    {passwordState.confirmPassword && (
                      <span
                        className={`font-mono text-[9px] ${
                          passwordState.newPassword ===
                          passwordState.confirmPassword
                            ? "text-emerald-500"
                            : "text-rose-500"
                        }`}
                      >
                        {passwordState.newPassword ===
                        passwordState.confirmPassword
                          ? "Matches"
                          : "Mismatch"}
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      value={passwordState.confirmPassword}
                      onChange={(e) =>
                        setPasswordState({
                          ...passwordState,
                          confirmPassword: e.target.value,
                        })
                      }
                      placeholder="Repeat new password"
                      className="w-full bg-surface-elevated border border-border-subtle rounded-xl pl-3.5 pr-8 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-colors"
                      required
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={13} />
                      ) : (
                        <Eye size={13} />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Submit Action */}
              <div className="pt-2 border-t border-border-subtle flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmittingPassword}
                  className="flex items-center gap-2 px-5 py-2.5 bg-surface-elevated hover:bg-surface border border-border-subtle text-text-primary text-xs font-semibold rounded-lg active:scale-[0.98] transition-all cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isSubmittingPassword ? (
                    <>
                      <Loader2
                        size={14}
                        className="animate-spin text-accent"
                      />
                      <span>Updating Credentials...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound size={14} />
                      <span>Update Password</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* 3. AI Personalization (Role, Field & Qualification) */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
              <div>
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <GraduationCap size={16} className="text-accent" />
                  <span>AI Personalization</span>
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Role, domain, and qualification used to calibrate RAG explanations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPersonalizationOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-surface-elevated hover:bg-surface border border-border-subtle text-xs font-semibold text-text-primary transition-colors cursor-pointer shrink-0"
              >
                {authUser?.personalization?.isComplete
                  ? "Edit Personalization"
                  : "Complete Personalization"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-surface-elevated border border-border-subtle">
                <p className="font-mono text-[10px] uppercase text-text-muted">Role</p>
                <p className="text-xs font-semibold text-text-primary mt-0.5 truncate">
                  {authUser?.personalization?.role || "Not set"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-surface-elevated border border-border-subtle">
                <p className="font-mono text-[10px] uppercase text-text-muted">Field</p>
                <p className="text-xs font-semibold text-text-primary mt-0.5 truncate">
                  {authUser?.personalization?.field || "Not set"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-surface-elevated border border-border-subtle">
                <p className="font-mono text-[10px] uppercase text-text-muted">Qualification</p>
                <p className="text-xs font-semibold text-text-primary mt-0.5 truncate">
                  {authUser?.personalization?.qualification || "Not set"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ProfilePersonalizationModal
        isOpen={isPersonalizationOpen}
        onClose={() => setIsPersonalizationOpen(false)}
      />
    </div>
  );
}

export default ProfileView;
