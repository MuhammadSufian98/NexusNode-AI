"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Cpu,
  Database,
  Globe,
  Key,
  Trash2,
  RefreshCw,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  ChevronRight,
  Server,
  Layers,
  HardDrive,
  Sliders,
  Terminal,
  Sparkles,
  HelpCircle,
} from "lucide-react";
import { useSettingsStore, useDocumentStore, useAuth, useUiStore } from "@/store";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import ApiKeyGuideModal from "@/components/settings/ApiKeyGuideModal";
import { BYOK_PROVIDERS, getProviderMeta } from "@/lib/byokProviders";
import {
  useCompanion,
  COMPANION_AURAS,
  COMPANION_PERSONALITIES,
} from "@/components/companion";

const TABS = [
  {
    id: "neural",
    label: "AI Models & Keys",
    tag: "Custom AI Keys",
    icon: Cpu,
    description: "Provider routing & encrypted credentials",
  },
  {
    id: "vault",
    label: "Storage & Maintenance",
    tag: "Passages & History",
    icon: Database,
    description: "Search indexing & data lifecycle",
  },
  {
    id: "general",
    label: "Workspace & Companion",
    tag: "Language & Nexo",
    icon: Globe,
    description: "Localization & Nexo companion",
  },
];

const tabVariants = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.16, ease: "easeOut" },
  },
  exit: { opacity: 0, y: -4, transition: { duration: 0.1 } },
};

export function SettingsView() {
  const savedConfig = useSettingsStore((state) => state.savedConfig);
  const selectedProvider = useSettingsStore((state) => state.selectedProvider);
  const selectedModel = useSettingsStore((state) => state.selectedModel);
  const useCustomKeys = useSettingsStore((state) => state.useCustomKeys);
  const apiKey = useSettingsStore((state) => state.apiKey);
  const language = useSettingsStore((state) => state.language);
  const loadingConfig = useSettingsStore((state) => state.loadingConfig);
  const savingKey = useSettingsStore((state) => state.savingKey);
  const togglingKey = useSettingsStore((state) => state.togglingKey);
  const removingKey = useSettingsStore((state) => state.removingKey);
  const wiping = useSettingsStore((state) => state.wiping);
  const resetting = useSettingsStore((state) => state.resetting);
  const indexing = useSettingsStore((state) => state.indexing);
  const loadSettings = useSettingsStore((state) => state.loadSettings);
  const saveNeuralKey = useSettingsStore((state) => state.saveNeuralKey);
  const toggleCustomKeys = useSettingsStore((state) => state.toggleCustomKeys);
  const removeNeuralKey = useSettingsStore((state) => state.removeNeuralKey);
  const purgeVault = useSettingsStore((state) => state.purgeVault);
  const clearChatLogs = useSettingsStore((state) => state.clearChatLogs);
  const reindexAssets = useSettingsStore((state) => state.reindexAssets);
  const setSelectedProvider = useSettingsStore((state) => state.setSelectedProvider);
  const setSelectedModel = useSettingsStore((state) => state.setSelectedModel);
  const setApiKey = useSettingsStore((state) => state.setApiKey);
  const setLanguage = useSettingsStore((state) => state.setLanguage);

  const fetchDocuments = useDocumentStore((state) => state.fetchDocuments);

  const user = useAuth((state) => state.user);
  const quota = useAuth((state) => state.quota) || {
    plan: "",
    planTier: user?.planTier || "free",
    resetDate: "Daily",
    tokens: { used: 0, limit: 0, percent: 0 },
    storage: { usedMB: 0, limitMB: 0, percent: 0 },
    documents: { used: 0, limit: 0, percent: 0 },
  };

  const isUnlimitedPlan = user?.planTier === "unlimited";
  const storageUsedMB = quota.storage?.usedMB ?? 0;
  const storageLimitMB = quota.storage?.limitMB ?? 0;
  const storagePercent = quota.storage?.percent ?? 0;

  const tokensUsed = user?.tokensUsedToday ?? quota.tokens?.used ?? 0;
  const tokensLimit = user?.limits?.dailyTokenLimit ?? quota.tokens?.limit ?? 0;
  const webSearchesUsedToday = user?.webSearchesUsedToday ?? 0;
  const planTier = user?.planTier || quota.planTier || "free";
  const tokenPercent = isUnlimitedPlan
    ? 0
    : tokensLimit > 0
    ? Math.min(100, Math.round((tokensUsed / tokensLimit) * 100))
    : quota.tokens?.percent ?? 0;

  const docsUsed = quota.documents?.used ?? 0;
  const docsLimit = user?.limits?.maxDocuments ?? quota.documents?.limit ?? 0;
  const docsPercent =
    docsLimit > 0
      ? Math.min(100, Math.round((docsUsed / docsLimit) * 100))
      : quota.documents?.percent ?? 0;

  const settingsTab = useUiStore((state) => state.settingsTab);
  const focusByok = useUiStore((state) => state.focusByok);
  const clearFocusByok = useUiStore((state) => state.clearFocusByok);
  const [activeTab, setActiveTab] = useState(settingsTab || "neural");
  const setShowTutorial = useAuth((state) => state.setShowTutorial);
  const setActiveSection = useUiStore((state) => state.setActiveSection);
  const byokSectionRef = useRef(null);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState(null);
  const {
    name: companionName,
    config: companionConfig,
    setPersonality: setCompanionPersonality,
    setAura: setCompanionAura,
    toggleIdleThoughts,
    toggleHoverReactions,
    setIsSleeping: setCompanionSleeping,
    react: companionReact,
  } = useCompanion();
  const [showApiKey, setShowApiKey] = useState(false);
  const [confirmPurgeText, setConfirmPurgeText] = useState("");
  const [showPurgePrompt, setShowPurgePrompt] = useState(false);
  const [showClearLogsPrompt, setShowClearLogsPrompt] = useState(false);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (!focusByok) return;
    clearFocusByok();
    const timer = setTimeout(() => {
      setActiveTab("neural");
      byokSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => clearTimeout(timer);
  }, [focusByok, clearFocusByok]);

  const activeProviderMeta = getProviderMeta(selectedProvider);
  const activeSavedProvider = savedConfig?.[selectedProvider] || {};
  const hasSavedKey = Boolean(
    activeSavedProvider.configured ||
      user?.byok?.hasKey ||
      Object.values(savedConfig || {}).some((entry) => entry?.configured)
  );
  const bannerMaskedKey =
    activeSavedProvider.maskedKey || user?.byok?.maskedKey || "••••••••";

  const handleSaveKey = async () => {
    if (!apiKey.trim()) {
      setKeyFeedback({ type: "error", text: "Please enter an API key before verifying." });
      return;
    }
    setKeyFeedback(null);
    const res = await saveNeuralKey({
      provider: selectedProvider,
      model: selectedModel,
      apiKey: apiKey.trim(),
      useCustomKeys: true,
    });
    if (res?.ok) {
      setKeyFeedback({ type: "success", text: res.message || "Key verified and encrypted." });
    } else {
      setKeyFeedback({ type: "error", text: res?.message || "Key verification failed." });
    }
  };

  const handleWipeVault = async () => {
    if (confirmPurgeText !== "CONFIRM_DELETE") return;
    const success = await purgeVault();
    if (success) {
      setShowPurgePrompt(false);
      setConfirmPurgeText("");
      if (typeof fetchDocuments === "function") await fetchDocuments();
    }
  };

  const handleResetHistory = async () => {
    const success = await clearChatLogs();
    if (success) {
      setShowClearLogsPrompt(false);
    }
  };

  const handleReindex = async () => {
    await reindexAssets();
  };

  return (
    <div className="w-full h-full min-h-0 flex flex-col lg:flex-row bg-transparent select-none overflow-hidden">
      {/* ========================================================= */}
      {/* 1. LEFT NAVIGATION RAIL                                   */}
      {/* ========================================================= */}
      <aside className="w-full lg:w-72 xl:w-80 flex flex-col bg-surface border-b lg:border-b-0 lg:border-r border-border-subtle shrink-0">
        <div className="p-4 border-b border-border-subtle">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-surface-elevated border border-border-subtle flex items-center justify-center text-text-primary shrink-0">
              <Sliders size={16} />
            </div>
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-text-primary">
                System Control
              </h2>
              <p className="font-mono text-[9px] text-text-muted">
                NexusNode Core v2.4 • In-Memory
              </p>
            </div>
          </div>
        </div>

        {/* Tab Buttons List */}
        <nav className="p-2 space-y-1 overflow-x-auto lg:overflow-x-visible flex lg:flex-col shrink-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-center justify-between group active:scale-[0.98] transition-transform duration-100 ease-out ${
                  isActive
                    ? "bg-surface-elevated border-border-subtle text-text-primary"
                    : "bg-transparent border-transparent hover:bg-surface-elevated text-text-secondary"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                      isActive
                        ? "bg-citation-bg border-citation-border text-citation-accent"
                        : "bg-surface-elevated border-border-subtle text-text-muted group-hover:text-text-primary"
                    }`}
                  >
                    <Icon size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate leading-tight">
                      {tab.label}
                    </p>
                    <p className="font-mono text-[9px] text-text-muted truncate mt-0.5">
                      {tab.tag}
                    </p>
                  </div>
                </div>

                <ChevronRight
                  size={13}
                  className={`hidden lg:block transition-transform shrink-0 ${
                    isActive
                      ? "text-citation-accent translate-x-0.5"
                      : "text-text-muted group-hover:text-text-secondary"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Bottom Hardware Status Badge */}
        <div className="hidden lg:block mt-auto p-4 border-t border-border-subtle">
          <div className="p-3 rounded-xl bg-surface border border-border-subtle space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] font-bold text-text-muted uppercase">
                Encryption Engine
              </span>
              <span className="font-mono text-[9px] font-bold text-emerald-500 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.2 rounded">
                AES-256-GCM
              </span>
            </div>
            <div className="flex items-center justify-between text-text-secondary">
              <span className="text-[11px] font-medium">Volatile Sandbox</span>
              <span className="font-mono text-[10px] font-bold text-text-primary">
                Isolated
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* ========================================================= */}
      {/* 2. RIGHT WORKSPACE STAGE                                  */}
      {/* ========================================================= */}
      <section
        className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-6"
        data-lenis-prevent
      >
        <div className="max-w-6xl mx-auto space-y-6">
          <AnimatePresence mode="wait">
            {/* ========================================================= */}
            {/* TAB 1: NEURAL ENGINE & BYOK KEYS                         */}
            {/* ========================================================= */}
            {activeTab === "neural" && (
              <motion.div
                key="neural-panel"
                variants={tabVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-5"
              >
                {/* Dedicated Usage & Account Limits Section */}
                <div className="bg-surface rounded-xl p-5 sm:p-6 space-y-5 border border-border-subtle shadow-xs">
                  {/* Section Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle/60 pb-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-text-muted">
                          Account Allowance
                        </span>
                        <InfoTooltip text="Live monthly quotas for your account tier. Token counts automatically update after each chat response." />
                      </div>
                      <h3 className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight">
                        Usage & Account Limits
                      </h3>
                      <p className="font-mono text-xs text-text-muted flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                        <span>Resets on {quota.resetDate || "Dec 1, 2026"}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <span className="px-3 py-1 rounded-full bg-accent-soft border border-accent/25 text-accent font-mono text-xs font-bold tracking-tight">
                        {quota.plan || "Standard Plan"}
                      </span>
                    </div>
                  </div>

                  {/* 3 Metered Rows */}
                  <div className="space-y-4">
                    {/* Row 1: Cloud PDF Storage */}
                    <div className="p-3.5 rounded-xl bg-surface-elevated/70 border border-border-subtle space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center text-text-secondary border border-border-subtle shrink-0">
                            <HardDrive size={15} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-text-primary">
                              Cloud PDF Storage
                            </p>
                            <p className="text-[10px] text-text-muted">
                              Total size of uploaded and vectorized documents
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="font-mono text-xs font-bold text-text-primary tabular-nums">
                            {storageUsedMB} MB / {storageLimitMB} MB
                          </p>
                          <p className="font-mono text-[10px] text-text-muted tabular-nums">
                            {storagePercent}%
                          </p>
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-surface border border-border-subtle/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent transition-all duration-500 ease-out"
                          style={{
                            width: `${Math.min(100, Math.max(0, storagePercent))}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Row 2: Monthly AI Tokens */}
                    <div className="p-3.5 rounded-xl bg-surface-elevated/70 border border-border-subtle space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center text-accent border border-border-subtle shrink-0">
                            <Cpu size={15} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-text-primary">
                              Monthly AI Tokens
                            </p>
                            <p className="text-[10px] text-text-muted">
                              Context and generation tokens for built-in LLM
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="font-mono text-xs font-bold text-text-primary tabular-nums">
                            {isUnlimitedPlan
                              ? `${tokensUsed.toLocaleString()} / Unlimited`
                              : `${tokensUsed.toLocaleString()} / ${tokensLimit.toLocaleString()} tokens`}
                          </p>
                          <p
                            className={`font-mono text-[10px] tabular-nums ${
                              tokenPercent >= 100
                                ? "text-rose-500 font-bold"
                                : tokenPercent >= 80
                                ? "text-amber-500 font-bold"
                                : "text-text-muted"
                            }`}
                          >
                            {isUnlimitedPlan ? "Unlimited" : `${tokenPercent}%`}
                          </p>
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-surface border border-border-subtle/60 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out ${
                            tokenPercent >= 100
                              ? "bg-rose-500"
                              : tokenPercent >= 80
                              ? "bg-amber-500"
                              : "bg-accent"
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(0, tokenPercent))}%`,
                          }}
                        />
                      </div>

                      {/* Read-Only Plan Tier & Web Searches Telemetry */}
                      <div className="flex items-center justify-between pt-2 border-t border-border-subtle/60 text-[10px] font-mono text-text-muted">
                        <span>
                          Plan Tier:{" "}
                          <strong className="text-text-primary uppercase">
                            {planTier}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          Web Searches Today:{" "}
                          <strong className="text-text-primary">
                            {Number(webSearchesUsedToday).toLocaleString()}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Row 3: Uploaded Documents */}
                    <div className="p-3.5 rounded-xl bg-surface-elevated/70 border border-border-subtle space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center text-text-secondary border border-border-subtle shrink-0">
                            <Database size={15} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-text-primary">
                              Uploaded Documents
                            </p>
                            <p className="text-[10px] text-text-muted">
                              Simultaneous active PDFs in your vector vault
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="font-mono text-xs font-bold text-text-primary tabular-nums">
                            {docsUsed} / {docsLimit} PDFs
                          </p>
                          <p className="font-mono text-[10px] text-text-muted tabular-nums">
                            {docsPercent}%
                          </p>
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-surface border border-border-subtle/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent transition-all duration-500 ease-out"
                          style={{
                            width: `${Math.min(100, Math.max(0, docsPercent))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Helpful Unlimited Note */}
                  <div className="p-3.5 rounded-xl bg-surface-elevated border border-border-subtle flex items-start gap-2.5">
                    <Sparkles size={15} className="text-accent shrink-0 mt-0.5" />
                    <p className="text-xs text-text-secondary leading-relaxed">
                      Need unlimited tokens? Add your own Groq, OpenAI, or Gemini API key below to bypass monthly token limits.
                    </p>
                  </div>
                </div>

                {/* API Keys & Custom Models (BYOK) Section */}
                <div
                  ref={byokSectionRef}
                  className="p-4 sm:p-5 rounded-xl bg-surface border border-border-subtle space-y-4 shadow-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle/70">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-text-muted">
                          Bring Your Own Key (BYOK)
                        </span>
                        <InfoTooltip text="Encrypted with AES-256-GCM at rest. Platform daily tokens are paused while your custom key is active." />
                      </div>
                      <h3 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                        API Keys &amp; Custom Models (BYOK)
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsGuideOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-elevated hover:bg-accent-soft border border-border-subtle hover:border-accent/30 text-[11px] font-semibold text-text-primary transition-colors cursor-pointer"
                      >
                        <HelpCircle size={13} className="text-accent" />
                        <span>How to Get Your API Key</span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={useCustomKeys}
                        disabled={togglingKey || !hasSavedKey}
                        onClick={() => toggleCustomKeys(!useCustomKeys)}
                        title={
                          hasSavedKey
                            ? "Enable or pause your custom API key"
                            : "Save an API key first to enable BYOK"
                        }
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[10px] font-mono font-bold uppercase transition-all cursor-pointer disabled:opacity-50 ${
                          useCustomKeys
                            ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-500"
                            : "bg-surface-elevated border-border-subtle text-text-muted"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            useCustomKeys ? "bg-emerald-500 animate-pulse" : "bg-text-muted"
                          }`}
                        />
                        <span>{useCustomKeys ? "Personal Key Active" : "Personal Key Paused"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Connected Personal API Key Status Banner */}
                  {hasSavedKey && (
                    <div
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        useCustomKeys
                          ? "bg-emerald-500/10 border-emerald-500/35"
                          : "bg-surface-elevated/80 border-border-subtle"
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider border ${
                              useCustomKeys
                                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                                : "bg-surface border-border-subtle text-text-secondary"
                            }`}
                          >
                            <CheckCircle2 size={11} />
                            <span>
                              {useCustomKeys
                                ? "Active • Using Personal API Key"
                                : "Paused • Using NexusNode Free Quota"}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-text-primary">
                            {activeProviderMeta.name} • {selectedModel}
                          </span>
                        </div>
                        <p className="text-[11px] text-text-secondary leading-snug">
                          Connected Personal API Key:{" "}
                          <span className="font-mono font-semibold text-text-primary">
                            {bannerMaskedKey}
                          </span>
                        </p>
                      </div>

                      {activeSavedProvider.configured && (
                        <button
                          type="button"
                          disabled={removingKey}
                          onClick={() => removeNeuralKey(selectedProvider)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/15 text-rose-500 text-[11px] font-semibold cursor-pointer disabled:opacity-40 shrink-0 self-start sm:self-auto"
                        >
                          <Trash2 size={12} />
                          <span>Remove Key</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* 4-Provider Segmented Selector */}
                  <div className="space-y-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Select AI Provider
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {BYOK_PROVIDERS.map((p) => {
                        const isSelected = selectedProvider === p.id;
                        const isSaved = Boolean(savedConfig?.[p.id]?.configured);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSelectedProvider(p.id);
                              setKeyFeedback(null);
                            }}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                              isSelected
                                ? "bg-accent-soft border-accent ring-1 ring-accent"
                                : "bg-surface-elevated/60 border-border-subtle hover:border-accent/40"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5 mb-1">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-text-primary">
                                {p.short}
                              </span>
                              {isSaved && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-500 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                                  <CheckCircle2 size={9} />
                                  <span>Saved</span>
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-bold text-text-primary truncate">
                              {p.name}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dynamic Model Selector Dropdown */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="byok-model-select"
                        className="text-xs font-bold text-text-primary block"
                      >
                        Model Selection ({activeProviderMeta.name})
                      </label>
                      <select
                        id="byok-model-select"
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value)}
                        className="w-full bg-surface-elevated border border-border-subtle focus:border-accent rounded-xl py-2 px-3 text-xs font-mono text-text-primary outline-none cursor-pointer"
                      >
                        {activeProviderMeta.models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Saved Key Status Pill + Remove Action */}
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold text-text-primary block">
                        Stored Key Status
                      </span>
                      <div className="h-[34px] px-3 rounded-xl bg-surface-elevated border border-border-subtle flex items-center justify-between gap-2">
                        {activeSavedProvider.configured ? (
                          <>
                            <span className="font-mono text-[11px] text-emerald-500 font-semibold truncate">
                              {activeSavedProvider.maskedKey || "Configured"}
                            </span>
                            <button
                              type="button"
                              disabled={removingKey}
                              onClick={() => removeNeuralKey(selectedProvider)}
                              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-500 hover:text-rose-400 cursor-pointer disabled:opacity-40 shrink-0"
                            >
                              <Trash2 size={12} />
                              <span>Remove Key</span>
                            </button>
                          </>
                        ) : (
                          <span className="font-mono text-[11px] text-text-muted">
                            No {activeProviderMeta.name} key saved yet
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* API Key Input & Verify Button */}
                  <div className="space-y-2">
                    <label
                      htmlFor="byok-api-key-input"
                      className="text-xs font-bold text-text-primary block"
                    >
                      {activeProviderMeta.name} Secret Key
                    </label>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="relative flex-1">
                        <Key
                          size={13}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted"
                        />
                        <input
                          id="byok-api-key-input"
                          type={showApiKey ? "text" : "password"}
                          value={apiKey}
                          onChange={(e) => {
                            setApiKey(e.target.value);
                            if (keyFeedback) setKeyFeedback(null);
                          }}
                          placeholder={activeProviderMeta.placeholder}
                          className="w-full bg-surface-elevated border border-border-subtle focus:border-accent focus:bg-surface rounded-xl py-2 pl-9 pr-10 text-xs font-mono text-text-primary placeholder:text-text-muted outline-none transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKey(!showApiKey)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-0.5 cursor-pointer"
                          title={showApiKey ? "Hide Key" : "Show Key"}
                        >
                          {showApiKey ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleSaveKey}
                        disabled={savingKey || !apiKey.trim()}
                        className="flex items-center justify-center gap-1.5 px-4 py-2 bg-accent text-accent-fg hover:opacity-95 rounded-lg text-xs font-semibold active:scale-[0.98] transition-all disabled:opacity-40 disabled:pointer-events-none cursor-pointer shrink-0 shadow-xs"
                      >
                        {savingKey ? (
                          <>
                            <Loader2 size={13} className="animate-spin" />
                            <span>Verifying...</span>
                          </>
                        ) : (
                          <>
                            <Lock size={13} />
                            <span>Verify &amp; Save Key</span>
                          </>
                        )}
                      </button>
                    </div>

                    {keyFeedback && (
                      <p
                        className={`text-[11px] font-medium flex items-center gap-1.5 ${
                          keyFeedback.type === "success"
                            ? "text-emerald-500"
                            : "text-rose-500"
                        }`}
                      >
                        {keyFeedback.type === "success" ? (
                          <CheckCircle2 size={12} />
                        ) : (
                          <AlertTriangle size={12} />
                        )}
                        <span>{keyFeedback.text}</span>
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ========================================================= */}
            {/* TAB 2: VAULT OPERATIONS & MAINTENANCE                     */}
            {/* ========================================================= */}
            {activeTab === "vault" && (
              <motion.div
                key="vault-panel"
                variants={tabVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-4"
              >
                {/* Header */}
                <div className="p-4 sm:p-5 rounded-xl bg-surface border border-border-subtle space-y-1 shadow-xs">
                  <h3 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                    Storage & Search Index Maintenance
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed max-w-xl">
                    Refresh search passages, re-index documents, or clear conversation history while preserving your files.
                  </p>
                </div>

                {/* Safe Actions Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Action: Reindex */}
                  <div className="p-4 rounded-xl bg-surface border border-border-subtle flex flex-col justify-between gap-3 shadow-xs">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <div className="w-7 h-7 rounded-lg bg-surface-elevated flex items-center justify-center text-accent">
                          <RefreshCw size={14} />
                        </div>
                        <h4 className="text-xs font-bold text-text-primary flex items-center">
                          <span>Refresh Search Index</span>
                          <InfoTooltip text="Re-indexes document passages to ensure high-accuracy search retrieval." />
                        </h4>
                      </div>
                      <p className="text-[11px] text-text-muted leading-relaxed">
                        Re-indexes document passages to ensure high-accuracy search retrieval.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleReindex}
                      disabled={indexing}
                      className="self-start flex items-center gap-1.5 px-3 py-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle rounded-lg text-xs font-medium text-text-primary active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {indexing && (
                        <Loader2
                          size={12}
                          className="animate-spin text-accent"
                        />
                      )}
                      <span>
                        {indexing ? "Synchronizing..." : "Run Re-index"}
                      </span>
                    </button>
                  </div>

                  {/* Action: Clear Logs */}
                  <div className="p-4 rounded-xl bg-surface border border-border-subtle flex flex-col justify-between gap-3 shadow-xs">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <div className="w-7 h-7 rounded-lg bg-surface-elevated flex items-center justify-center text-text-secondary">
                          <Trash2 size={14} />
                        </div>
                        <h4 className="text-xs font-bold text-text-primary flex items-center">
                          <span>Clear Chat History</span>
                          <InfoTooltip text="Deletes past chat conversation history while keeping your uploaded documents intact." />
                        </h4>
                      </div>
                      <p className="text-[11px] text-text-muted leading-relaxed">
                        Deletes past chat conversation history while keeping your uploaded documents intact.
                      </p>
                    </div>

                    {!showClearLogsPrompt ? (
                      <button
                        type="button"
                        onClick={() => setShowClearLogsPrompt(true)}
                        disabled={resetting}
                        className="self-start flex items-center gap-1.5 px-3 py-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle rounded-lg text-xs font-medium text-text-primary active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 size={12} />
                        <span>Clear Chats</span>
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleResetHistory}
                          disabled={resetting}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                        >
                          {resetting && (
                            <Loader2 size={12} className="animate-spin" />
                          )}
                          <span>{resetting ? "Purging..." : "Confirm Clear"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowClearLogsPrompt(false)}
                          disabled={resetting}
                          className="px-3 py-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle text-text-secondary rounded-lg text-xs font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Danger Zone Card */}
                <div className="p-4 sm:p-5 rounded-xl border border-rose-500/25 bg-rose-500/5 space-y-3 shadow-xs">
                  <div className="flex items-center gap-2 text-rose-500">
                    <AlertTriangle size={16} />
                    <h4 className="text-xs font-extrabold uppercase tracking-wider">
                      Destructive Action: Complete Vault Reset
                    </h4>
                  </div>
                  <p className="text-xs text-text-muted leading-relaxed">
                    Permanently deletes all uploaded PDFs, indexed passages, knowledge graphs, and conversation history.
                  </p>

                  {!showPurgePrompt ? (
                    <button
                      type="button"
                      onClick={() => setShowPurgePrompt(true)}
                      className="px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-500 rounded-lg text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
                    >
                      Initiate Reset
                    </button>
                  ) : (
                    <div className="p-3 bg-surface rounded-xl border border-rose-500/30 space-y-2">
                      <p className="font-mono text-[10px] text-rose-500 font-bold">
                        Type CONFIRM_DELETE to proceed:
                      </p>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={confirmPurgeText}
                          onChange={(e) => setConfirmPurgeText(e.target.value)}
                          placeholder="CONFIRM_DELETE"
                          className="bg-surface-elevated border border-rose-500/30 rounded-lg px-2.5 py-1.5 text-xs font-mono text-text-primary outline-none flex-1 focus:border-rose-500"
                        />
                        <button
                          type="button"
                          onClick={handleWipeVault}
                          disabled={
                            confirmPurgeText !== "CONFIRM_DELETE" || wiping
                          }
                          className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold disabled:opacity-40 transition-colors cursor-pointer shrink-0 active:scale-[0.98] transition-transform duration-100 ease-out shadow-xs"
                        >
                          {wiping ? "Destroying..." : "Execute Reset"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowPurgePrompt(false);
                            setConfirmPurgeText("");
                          }}
                          className="px-3 py-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle text-text-secondary rounded-lg text-xs font-medium cursor-pointer active:scale-[0.98] transition-transform duration-100 ease-out"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* ========================================================= */}
            {/* TAB 3: GENERAL PREFERENCES                                */}
            {/* ========================================================= */}
            {activeTab === "general" && (
              <motion.div
                key="general-panel"
                variants={tabVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-4"
              >
                <div className="p-4 sm:p-5 rounded-2xl bg-surface border border-border-subtle space-y-1">
                  <h3 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                    Workspace &amp; Companion Preferences
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed max-w-xl">
                    Configure system localization and customize your interactive Nexo companion.
                  </p>
                </div>

                {/* Language Selector */}
                <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-2.5">
                  <label className="text-xs font-bold text-text-primary block">
                    Localization
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full bg-surface-elevated border border-border-subtle rounded-xl p-2.5 text-xs font-medium text-text-primary focus:outline-none focus:border-accent cursor-pointer"
                  >
                    <option value="en">English (United States)</option>
                    <option value="es">Español (Spanish)</option>
                    <option value="fr">Français (French)</option>
                    <option value="de">Deutsch (German)</option>
                  </select>
                </div>

                {/* AI Companion (Nexo) Settings Card */}
                <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles size={15} className="text-accent" />
                      <div>
                        <h3 className="text-xs font-bold text-text-primary">
                          AI Companion ({companionName})
                        </h3>
                        <p className="text-[11px] text-text-muted">
                          Customize your interactive 3D workspace companion
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCompanionSleeping(!companionConfig.isSleeping)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                        !companionConfig.isSleeping
                          ? "bg-accent text-white border-accent"
                          : "bg-surface-elevated text-text-secondary border-border-subtle"
                      }`}
                    >
                      {companionConfig.isSleeping ? "Sleeping (Off)" : "Active (On)"}
                    </button>
                  </div>

                  {/* Aura Swatches */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-text-secondary block">
                      Gel Aura
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {Object.values(COMPANION_AURAS).map((aura) => {
                        const selected = companionConfig.skin === aura.id;
                        return (
                          <button
                            key={aura.id}
                            type="button"
                            onClick={() => setCompanionAura(aura.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer transition-colors ${
                              selected
                                ? "bg-accent-soft border-accent text-accent"
                                : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary"
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: aura.color }}
                            />
                            <span>{aura.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Personality Pills */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-text-secondary block">
                      Personality
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {COMPANION_PERSONALITIES.map((p) => {
                        const selected = companionConfig.personality === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setCompanionPersonality(p.id)}
                            className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-semibold cursor-pointer transition-colors ${
                              selected
                                ? "bg-accent-soft border-accent text-accent"
                                : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary"
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Toggles + Replay Walkthrough */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleIdleThoughts}
                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                          companionConfig.idleThoughtsEnabled
                            ? "bg-accent-soft border-accent text-accent"
                            : "bg-surface-elevated border-border-subtle text-text-muted"
                        }`}
                      >
                        Idle Thoughts: {companionConfig.idleThoughtsEnabled ? "ON" : "OFF"}
                      </button>
                      <button
                        type="button"
                        onClick={toggleHoverReactions}
                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                          companionConfig.hoverReactionsEnabled
                            ? "bg-accent-soft border-accent text-accent"
                            : "bg-surface-elevated border-border-subtle text-text-muted"
                        }`}
                      >
                        Hover Reactions: {companionConfig.hoverReactionsEnabled ? "ON" : "OFF"}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setCompanionSleeping(false);
                        await setShowTutorial(true);
                        setActiveSection("documents");
                        window.dispatchEvent(new CustomEvent("nexus:start-tour"));
                      }}
                      className="px-3 py-1.5 rounded-xl bg-accent text-white text-[11px] font-semibold cursor-pointer hover:opacity-95 active:scale-[0.98] transition-transform"
                    >
                      Rewatch Tutorial
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <ApiKeyGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        initialProvider={selectedProvider}
      />
    </div>
  );
}

export default SettingsView;
