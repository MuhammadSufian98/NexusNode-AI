"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Check,
  Loader2,
  Sparkles,
  Trash2,
  FileText,
  Clock,
  AlertCircle,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { documentsApi } from "@/services/documentsApi";
import { useDocumentStore, useUiStore } from "@/store";

const VERDICT_META = {
  VERIFIED: {
    label: "VERIFIED",
    filterLabel: "Verified",
    icon: CheckCircle2,
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pillCls: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
    activePillCls: "bg-emerald-600 text-white border-emerald-600",
    highlightCls:
      "bg-emerald-50 border-b-2 border-emerald-500 text-emerald-950 hover:bg-emerald-100/80",
  },
  PARTIAL: {
    label: "PARTIAL",
    filterLabel: "Partial",
    icon: AlertTriangle,
    badgeCls: "bg-amber-50 text-amber-700 border-amber-200",
    pillCls: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100",
    activePillCls: "bg-amber-500 text-white border-amber-500",
    highlightCls:
      "bg-amber-50 border-b-2 border-amber-500 text-amber-950 hover:bg-amber-100/80",
  },
  CONTRADICTED: {
    label: "CONTRADICTED",
    filterLabel: "Contradicted",
    icon: XCircle,
    badgeCls: "bg-rose-50 text-rose-700 border-rose-200",
    pillCls: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100",
    activePillCls: "bg-rose-600 text-white border-rose-600",
    highlightCls:
      "bg-rose-50 border-b-2 border-rose-500 text-rose-950 hover:bg-rose-100/80",
  },
  UNVERIFIED: {
    label: "UNVERIFIED",
    filterLabel: "Unverified",
    icon: HelpCircle,
    badgeCls: "bg-stone-100 text-stone-700 border-stone-200",
    pillCls: "bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-200",
    activePillCls: "bg-stone-700 text-white border-stone-700",
    highlightCls:
      "bg-stone-100 border-b-2 border-stone-400 text-stone-900 hover:bg-stone-200/80",
  },
};

function normalizeVerdict(raw) {
  const v = String(raw || "").trim().toUpperCase();
  if (v === "VERIFIED" || v === "SUPPORTED" || v === "TRUE") return "VERIFIED";
  if (v === "PARTIAL" || v === "PARTIALLY_SUPPORTED" || v === "MIXED") return "PARTIAL";
  if (v === "CONTRADICTED" || v === "REFUTED" || v === "FALSE") return "CONTRADICTED";
  return "UNVERIFIED";
}

function normalizeConfidence(raw) {
  const num = Number(raw);
  if (Number.isNaN(num)) return 0;
  if (num > 0 && num <= 1) return Math.round(num * 100);
  return Math.max(0, Math.min(100, Math.round(num)));
}

function toSafeString(val, fallback = "") {
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  return fallback;
}

function formatSummaryText(rawSummary, claimsLength = 0) {
  if (typeof rawSummary === "string") return rawSummary;
  if (rawSummary && typeof rawSummary === "object") {
    const total = Number(rawSummary.totalClaims ?? claimsLength) || 0;
    const verified = Number(rawSummary.verified ?? 0) || 0;
    const partial = Number(rawSummary.partial ?? 0) || 0;
    const contradicted = Number(rawSummary.contradicted ?? 0) || 0;
    const unverified = Number(rawSummary.unverified ?? 0) || 0;
    return `${verified} verified, ${partial} partial, ${contradicted} contradicted, ${unverified} unverified across ${total} claims.`;
  }
  return "";
}

function normalizeAuditResponse(raw, fallbackLatencyMs = 0) {
  const base = raw?.data?.data ?? raw?.data ?? raw ?? {};
  const rawClaims = Array.isArray(base.claims) ? base.claims : [];

  const claims = rawClaims.map((c, idx) => ({
    id: toSafeString(c.id || c._id, `claim_${idx}`),
    verdict: normalizeVerdict(c.verdict || c.status),
    confidence: normalizeConfidence(c.confidence ?? c.score ?? 85),
    originalSpan: toSafeString(
      c.originalSpan || c.claimText || c.claim || c.draftClaim || c.sentence || c.text
    ),
    draftClaim: toSafeString(
      c.claimText || c.claim || c.draftClaim || c.originalSpan || c.sentence || c.text
    ),
    evidenceQuote: toSafeString(
      c.evidenceQuote || c.evidence || c.quote || c.groundTruth || c.snippet
    ),
    rationale: toSafeString(c.rationale || c.explanation || c.reason),
    documentId: c.documentId || null,
    documentName: toSafeString(
      c.documentName || c.fileName || c.sourceName,
      "Document"
    ),
    page: Number(c.page ?? c.pageNumber ?? c.pageStart ?? 1) || 1,
  }));

  const rawScore = Number(base.trustScore ?? base.groundednessScore ?? base.score);
  const computedScore =
    !Number.isNaN(rawScore)
      ? rawScore > 0 && rawScore <= 1
        ? Math.round(rawScore * 100)
        : Math.max(0, Math.min(100, Math.round(rawScore)))
      : claims.length > 0
      ? Math.round(
          (claims.reduce(
            (acc, c) =>
              acc +
              (c.verdict === "VERIFIED" ? 1 : c.verdict === "PARTIAL" ? 0.5 : 0),
            0
          ) /
            claims.length) *
            100
        )
      : 0;

  return {
    trustScore: computedScore,
    summary: formatSummaryText(base.summary, claims.length),
    latencyMs: Number(base.latencyMs) || fallbackLatencyMs,
    claims,
  };
}

/**
 * Strips Markdown table pipes and separator lines so inline highlights never
 * break awkwardly across table rows.
 */
function cleanMarkdownTableNoise(str) {
  return String(str || "")
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, "")
    .replace(/\|/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Splits submitted draft text into segments matched against extracted claims
 * so every matched claim renders with an interactive inline highlight.
 */
function buildAnnotatedSegments(draftText, claims) {
  const cleanDraft = cleanMarkdownTableNoise(draftText);
  if (!cleanDraft) return [];
  if (!Array.isArray(claims) || claims.length === 0) {
    return [{ text: cleanDraft, claim: null }];
  }

  const matches = [];
  const lowerDraft = cleanDraft.toLowerCase();

  claims.forEach((claim) => {
    const rawTarget =
      typeof claim.originalSpan === "string" && claim.originalSpan
        ? claim.originalSpan
        : typeof claim.draftClaim === "string"
        ? claim.draftClaim
        : "";
    const target = cleanMarkdownTableNoise(rawTarget);
    if (!target || target.length < 6) return;
    let idx = lowerDraft.indexOf(target.toLowerCase());
    if (idx === -1 && target.length > 36) {
      // Fallback: match first 36 chars if LLM slightly normalized punctuation
      idx = lowerDraft.indexOf(target.slice(0, 36).toLowerCase());
    }
    if (idx !== -1) {
      matches.push({
        start: idx,
        end: Math.min(cleanDraft.length, idx + target.length),
        claim,
      });
    }
  });

  // Sort by start index and drop overlapping spans
  matches.sort((a, b) => a.start - b.start);
  const nonOverlapping = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start >= cursor) {
      nonOverlapping.push(m);
      cursor = m.end;
    }
  }

  if (nonOverlapping.length === 0) {
    return [{ text: cleanDraft, claim: null }];
  }

  const segments = [];
  let pos = 0;
  for (const m of nonOverlapping) {
    if (m.start > pos) {
      segments.push({ text: cleanDraft.slice(pos, m.start), claim: null });
    }
    segments.push({
      text: cleanDraft.slice(m.start, m.end),
      claim: m.claim,
    });
    pos = m.end;
  }
  if (pos < cleanDraft.length) {
    segments.push({ text: cleanDraft.slice(pos), claim: null });
  }
  return segments;
}

const EMPTY_ARRAY = [];

export default function ClaimAuditorWorkspace() {
  const rawDocuments = useDocumentStore((state) => state.documents);
  const documents = rawDocuments || EMPTY_ARRAY;
  const openCitationPreview = useUiStore((state) => state.openCitationPreview);
  const pendingAuditPayload = useUiStore((state) => state.pendingAuditPayload);
  const clearPendingAuditPayload = useUiStore(
    (state) => state.clearPendingAuditPayload
  );

  const readyDocuments = useMemo(
    () =>
      documents.filter(
        (d) => d.status === "ready" || d.status === "completed" || !d.status
      ),
    [documents]
  );

  const allReadyIds = useMemo(
    () => readyDocuments.map((d) => String(d.id || d._id)),
    [readyDocuments]
  );

  // Source scope: "all" | "specific"
  const [scopeMode, setScopeMode] = useState("all");
  const [selectedDocIds, setSelectedDocIds] = useState([]);

  // Draft input & audit state
  const [draftText, setDraftText] = useState("");
  const [auditedText, setAuditedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [auditResult, setAuditResult] = useState(null);
  const [verdictFilter, setVerdictFilter] = useState("ALL");
  const [focusedClaimId, setFocusedClaimId] = useState(null);

  const cardRefs = useRef({});

  const effectiveDocIds = useMemo(() => {
    if (scopeMode === "all" || selectedDocIds.length === 0) {
      return allReadyIds;
    }
    const validSet = new Set(allReadyIds);
    const filtered = selectedDocIds.filter((id) => validSet.has(id));
    return filtered.length > 0 ? filtered : allReadyIds;
  }, [scopeMode, selectedDocIds, allReadyIds]);

  const handleToggleAllPdfs = () => {
    setScopeMode("all");
    setSelectedDocIds([]);
  };

  const handleToggleSinglePdf = (docId) => {
    const id = String(docId);
    if (scopeMode === "all") {
      setScopeMode("specific");
      setSelectedDocIds([id]);
      return;
    }
    setSelectedDocIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      if (next.length === 0 || next.length === allReadyIds.length) {
        setScopeMode("all");
        return [];
      }
      return next;
    });
  };

  const runAudit = useCallback(
    async (textToAudit, overrideDocIds = null) => {
      const cleanText = String(textToAudit || "").trim();
      if (!cleanText) {
        toast.error("Paste or load a draft before running Claim Audit.");
        return;
      }
      const targetDocIds =
        Array.isArray(overrideDocIds) && overrideDocIds.length > 0
          ? overrideDocIds
          : effectiveDocIds;

      if (targetDocIds.length === 0) {
        toast.error("Upload or select at least one ready PDF to audit against.");
        return;
      }

      setLoading(true);
      setError("");
      setVerdictFilter("ALL");
      setFocusedClaimId(null);
      const startedAt = performance.now();

      try {
        const res = await documentsApi.auditClaims({
          text: cleanText,
          documentIds: targetDocIds,
        });
        const elapsedMs = Math.round(performance.now() - startedAt);
        const normalized = normalizeAuditResponse(res, elapsedMs);
        setAuditedText(cleanText);
        setAuditResult(normalized);
      } catch (err) {
        const msg = err?.message || "Failed to audit claims against your PDFs.";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [effectiveDocIds]
  );

  // Auto-run handoff when triggered from ChatView's "Audit Answer" button
  useEffect(() => {
    if (!pendingAuditPayload?.text) return;
    const { text, documentIds, autoRun } = pendingAuditPayload;
    clearPendingAuditPayload();

    const timerId = setTimeout(() => {
      setDraftText(String(text).slice(0, 4000));
      if (Array.isArray(documentIds) && documentIds.length > 0) {
        const validSet = new Set(allReadyIds);
        const validIds = documentIds.map(String).filter((id) => validSet.has(id));
        if (validIds.length > 0 && validIds.length < allReadyIds.length) {
          setScopeMode("specific");
          setSelectedDocIds(validIds);
        } else {
          setScopeMode("all");
          setSelectedDocIds([]);
        }
        if (autoRun) {
          runAudit(text, validIds.length > 0 ? validIds : allReadyIds);
        }
      } else if (autoRun) {
        runAudit(text);
      }
    }, 0);

    return () => clearTimeout(timerId);
  }, [pendingAuditPayload, clearPendingAuditPayload, allReadyIds, runAudit]);

  const handleRunLiveDemo = () => {
    if (readyDocuments.length === 0) {
      toast.error("Upload at least one ready PDF to run the live demo.");
      return;
    }
    const primaryDoc =
      readyDocuments.find((d) => effectiveDocIds.includes(String(d.id || d._id))) ||
      readyDocuments[0];
    const docName = primaryDoc?.name || "the uploaded PDF";
    const demoDraft = [
      `According to ${docName}, the system processes uploaded PDF documents into indexed chunks with page-level metadata for grounded retrieval.`,
      `The retrieval pipeline combines semantic vector similarity with lexical matching to surface relevant evidence passages.`,
      `Every generated answer includes clickable page citations so readers can inspect the original source context.`,
      `In the benchmark evaluation reported in ${docName}, the system achieved an overall accuracy of 99.8% with an average response latency of 0.05s across 50,000 queries.`,
    ].join(" ");
    setDraftText(demoDraft);
    runAudit(demoDraft);
  };

  const handleFocusClaim = (claimId) => {
    if (!claimId) return;
    setVerdictFilter("ALL");
    setFocusedClaimId(claimId);
    setTimeout(() => {
      const el = cardRefs.current[claimId];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }, 40);
  };

  const handleOpenCitation = (claim) => {
    const targetDoc =
      readyDocuments.find(
        (d) => String(d.id || d._id) === String(claim.documentId)
      ) ||
      readyDocuments.find((d) => d.name === claim.documentName) ||
      readyDocuments[0];

    openCitationPreview({
      documentId: claim.documentId || targetDoc?.id || targetDoc?._id,
      documentName: claim.documentName || targetDoc?.name || "Document.pdf",
      fileName: claim.documentName || targetDoc?.name || "Document.pdf",
      pageNumber: claim.page || 1,
      pageCount: targetDoc?.pages || targetDoc?.totalPageCount,
      textSnippet: claim.evidenceQuote || claim.draftClaim,
    });
  };

  const verdictCounts = useMemo(() => {
    const counts = { VERIFIED: 0, PARTIAL: 0, CONTRADICTED: 0, UNVERIFIED: 0 };
    (auditResult?.claims || []).forEach((c) => {
      counts[c.verdict] = (counts[c.verdict] || 0) + 1;
    });
    return counts;
  }, [auditResult]);

  const filteredClaims = useMemo(() => {
    const all = auditResult?.claims || [];
    if (verdictFilter === "ALL") return all;
    return all.filter((c) => c.verdict === verdictFilter);
  }, [auditResult, verdictFilter]);

  const annotatedSegments = useMemo(
    () => buildAnnotatedSegments(auditedText, auditResult?.claims || []),
    [auditedText, auditResult?.claims]
  );

  const scoreColorCls =
    (auditResult?.trustScore ?? 0) >= 80
      ? "text-emerald-600"
      : (auditResult?.trustScore ?? 0) >= 50
      ? "text-amber-600"
      : "text-rose-600";

  return (
    <div className="flex flex-col h-full min-h-0 w-full overflow-y-auto overflow-x-hidden bg-[#FAF9F6] text-[#1C1917] relative">
      {/* TOP SOURCE SCOPE BAR */}
      <header className="shrink-0 sticky top-0 z-20 border-b border-[#E6E2DA] bg-white/95 backdrop-blur-md px-3.5 sm:px-5 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto py-0.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#57534E] mr-1 shrink-0">
              Audit Scope:
            </span>
            <button
              type="button"
              onClick={handleToggleAllPdfs}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150 ease-out active:scale-[0.97] ${
                scopeMode === "all"
                  ? "bg-[#1C1917] text-white border-[#1C1917]"
                  : "bg-[#FAF9F6] hover:bg-[#F5F2EB] text-[#57534E] border-[#E6E2DA]"
              }`}
            >
              <Check size={11} className={scopeMode === "all" ? "opacity-100" : "opacity-40"} />
              <span>All Vault PDFs ({readyDocuments.length})</span>
            </button>

            {readyDocuments.map((doc) => {
              const id = String(doc.id || doc._id);
              const isSelected = scopeMode === "specific" && selectedDocIds.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleToggleSinglePdf(id)}
                  title={doc.name}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 max-w-[180px] cursor-pointer transition-all duration-150 ease-out active:scale-[0.97] ${
                    isSelected
                      ? "bg-[#D95D39]/10 text-[#D95D39] border-[#D95D39]/40 font-semibold"
                      : "bg-white hover:bg-[#F5F2EB] text-[#44403C] border-[#E6E2DA]"
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border text-[9px] ${
                      isSelected
                        ? "bg-[#D95D39] border-[#D95D39] text-white"
                        : "border-[#D6D3CD] bg-[#FAF9F6]"
                    }`}
                  >
                    {isSelected && <Check size={9} strokeWidth={3} />}
                  </span>
                  <span className="truncate">{doc.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* MAIN SPLIT-PANE WORKSPACE */}
      <div className="flex-1 p-4 lg:p-6">
        <div className="max-w-7xl mx-auto space-y-4">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError("")}
                className="p-1 rounded-lg hover:bg-rose-100 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X size={13} />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT PANE: DRAFT INPUT & QUICK DEMO TRIGGER */}
            <section className="lg:col-span-5 bg-white rounded-2xl border border-[#E6E2DA] p-4 sm:p-5 space-y-3.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#D95D39]/10 text-[#D95D39] flex items-center justify-center">
                    <FileText size={14} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#1C1917]">Draft to Verify</h2>
                    <p className="text-[11px] text-[#57534E]">
                      Every sentence is checked against your selected PDFs
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[10px] text-[#57534E]">
                  {draftText.length} / 4000
                </span>
              </div>

              <textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                maxLength={4000}
                rows={10}
                placeholder="Paste any thesis abstract, report paragraph, or AI-generated summary to verify every claim against your PDFs..."
                className="w-full rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] focus:bg-white focus:border-[#D95D39] focus:outline-none p-3.5 text-xs sm:text-sm text-[#1C1917] placeholder:text-[#57534E]/70 leading-relaxed resize-y min-h-[210px] transition-colors"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunLiveDemo}
                    disabled={loading || readyDocuments.length === 0}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F5F2EB] hover:bg-[#ECE7DC] border border-[#E6E2DA] text-[11px] font-semibold text-[#1C1917] cursor-pointer transition-all active:scale-[0.97] disabled:opacity-50"
                  >
                    <Sparkles size={12} className="text-[#D95D39]" />
                    <span>Test With Hidden Error (Live Demo)</span>
                  </button>

                  {draftText && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftText("");
                        setAuditResult(null);
                        setAuditedText("");
                        setError("");
                      }}
                      disabled={loading}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-semibold text-[#57534E] cursor-pointer transition-all active:scale-[0.97] disabled:opacity-50"
                    >
                      <Trash2 size={12} />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={loading || !draftText.trim() || readyDocuments.length === 0}
                  onClick={() => runAudit(draftText)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-45 transition-all duration-150 ease-out active:scale-[0.97]"
                >
                  {loading ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <ShieldCheck size={14} />
                  )}
                  <span>{loading ? "Auditing Claims..." : "Run Claim Audit"}</span>
                </button>
              </div>
            </section>

            {/* RIGHT PANE: GROUNDEDNESS TRUST SCORE & INTERACTIVE INLINE DIFF */}
            <section className="lg:col-span-7 space-y-4">
              {loading ? (
                <div className="bg-white rounded-2xl border border-[#E6E2DA] p-10 text-center space-y-3 shadow-2xs">
                  <div className="w-11 h-11 rounded-2xl bg-[#D95D39]/10 text-[#D95D39] flex items-center justify-center mx-auto">
                    <Loader2 size={22} className="animate-spin" />
                  </div>
                  <h3 className="text-sm font-bold text-[#1C1917]">
                    Verifying atomic claims against {effectiveDocIds.length} PDF(s)...
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Cross-checking numbers, entities, and citations for groundedness.
                  </p>
                </div>
              ) : !auditResult ? (
                <div className="bg-white rounded-2xl border border-[#E6E2DA] p-8 sm:p-10 text-center space-y-3 shadow-2xs">
                  <div className="w-11 h-11 rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] text-[#D95D39] flex items-center justify-center mx-auto">
                    <ShieldCheck size={22} />
                  </div>
                  <h3 className="text-base font-bold text-[#1C1917]">
                    Live Claim &amp; Citation Auditor
                  </h3>
                  <p className="text-xs sm:text-sm text-[#57534E] max-w-md mx-auto leading-relaxed">
                    Paste a paragraph on the left—or click{" "}
                    <strong className="text-[#1C1917]">Audit Answer</strong> on any AI response in
                    Chat—to score groundedness and inspect sentence-level PDF proof.
                  </p>
                </div>
              ) : (
                <>
                  {/* 1. TRUST SCORE BANNER */}
                  <div className="bg-white rounded-2xl border border-[#E6E2DA] p-4 sm:p-5 space-y-3.5 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div className="px-3.5 py-2 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-center">
                          <div className={`text-2xl font-extrabold leading-none ${scoreColorCls}`}>
                            {auditResult.trustScore}%
                          </div>
                          <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#57534E] mt-1">
                            Groundedness
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-[#1C1917]">
                              Audit Report ({auditResult.claims.length} Claims)
                            </h3>
                            {auditResult.latencyMs > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E2DA] font-mono text-[10px] text-[#57534E]">
                                <Clock size={10} />
                                {(auditResult.latencyMs / 1000).toFixed(1)}s
                              </span>
                            )}
                          </div>
                          {typeof auditResult.summary === "string" && auditResult.summary && (
                            <p className="text-xs text-[#57534E] leading-relaxed">
                              {auditResult.summary}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 4 Compact Verdict Filter Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E6E2DA]/80">
                      <button
                        type="button"
                        onClick={() => setVerdictFilter("ALL")}
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                          verdictFilter === "ALL"
                            ? "bg-[#1C1917] text-white border-[#1C1917]"
                            : "bg-[#FAF9F6] hover:bg-[#F5F2EB] text-[#57534E] border-[#E6E2DA]"
                        }`}
                      >
                        All ({auditResult.claims.length})
                      </button>

                      {["VERIFIED", "PARTIAL", "CONTRADICTED", "UNVERIFIED"].map((key) => {
                        const meta = VERDICT_META[key];
                        const isActive = verdictFilter === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() =>
                              setVerdictFilter((prev) => (prev === key ? "ALL" : key))
                            }
                            className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                              isActive ? meta.activePillCls : meta.pillCls
                            }`}
                          >
                            {meta.filterLabel} ({verdictCounts[key] || 0})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. INTERACTIVE ANNOTATED DRAFT VIEW */}
                  {auditedText && (
                    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-4 sm:p-5 space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
                          Interactive Annotated Draft
                        </span>
                        <span className="text-[11px] text-[#57534E]">
                          Click any highlighted claim to inspect evidence
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed text-[#1C1917] bg-[#FAF9F6] border border-[#E6E2DA] rounded-xl p-3.5 whitespace-pre-wrap">
                        {annotatedSegments.map((seg, idx) => {
                          if (!seg.claim) {
                            return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
                          }
                          const meta =
                            VERDICT_META[seg.claim.verdict] || VERDICT_META.UNVERIFIED;
                          const isFocused = focusedClaimId === seg.claim.id;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleFocusClaim(seg.claim.id)}
                              className={`inline text-left rounded px-1 py-0.5 cursor-pointer transition-all ${
                                meta.highlightCls
                              } ${isFocused ? "ring-2 ring-[#D95D39]" : ""}`}
                              title={`${meta.label} (${seg.claim.confidence}%) — Click to inspect`}
                            >
                              {seg.text}
                            </button>
                          );
                        })}
                      </p>
                    </div>
                  )}

                  {/* 3. ATOMIC CLAIM EVIDENCE CARDS */}
                  <div className="space-y-3">
                    {filteredClaims.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 text-center text-xs text-[#57534E]">
                        No claims match the selected filter.
                      </div>
                    ) : (
                      filteredClaims.map((claim, idx) => {
                        const meta = VERDICT_META[claim.verdict] || VERDICT_META.UNVERIFIED;
                        const VerdictIcon = meta.icon;
                        const isFocused = focusedClaimId === claim.id;

                        return (
                          <div
                            key={claim.id}
                            ref={(el) => {
                              cardRefs.current[claim.id] = el;
                            }}
                            className={`bg-white rounded-2xl border p-4 space-y-3 transition-all duration-200 ${
                              isFocused
                                ? "border-[#D95D39] ring-2 ring-[#D95D39]/20 shadow-sm"
                                : "border-[#E6E2DA] shadow-2xs"
                            }`}
                          >
                            {/* Header: Verdict Badge + Confidence + Citation Pill */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold ${meta.badgeCls}`}
                                >
                                  <VerdictIcon size={11} />
                                  {meta.label}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-[#57534E]">
                                  {claim.confidence}% confidence
                                </span>
                                <span className="font-mono text-[10px] text-[#57534E]">
                                  • Claim #{idx + 1}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleOpenCitation(claim)}
                                className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D95D39]/10 hover:bg-[#D95D39]/20 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold cursor-pointer transition-colors active:scale-[0.97]"
                                title="Open PDF Citation Preview at this page"
                              >
                                [{typeof claim.documentName === "string" && claim.documentName ? claim.documentName : "Document"} • Page {claim.page}]
                              </button>
                            </div>

                            {/* Side-by-Side: Draft Claim vs PDF Ground-Truth Evidence Quote */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-3 space-y-1">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#57534E]">
                                  Draft Claim
                                </span>
                                <p className="text-xs text-[#1C1917] leading-relaxed">
                                  {(typeof claim.originalSpan === "string" && claim.originalSpan) ||
                                    (typeof claim.draftClaim === "string" && claim.draftClaim) ||
                                    "—"}
                                </p>
                              </div>

                              <div className="rounded-xl bg-[#F5F2EB]/70 border border-[#E6E2DA] p-3 space-y-1">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#D95D39]">
                                  PDF Ground-Truth Evidence
                                </span>
                                <p className="text-xs text-[#44403C] leading-relaxed italic">
                                  {typeof claim.evidenceQuote === "string" && claim.evidenceQuote
                                    ? `“${claim.evidenceQuote}”`
                                    : "No direct supporting quote found in selected PDFs."}
                                </p>
                              </div>
                            </div>

                            {/* Rationale */}
                            {typeof claim.rationale === "string" && claim.rationale && (
                              <p className="text-xs text-[#44403C] leading-relaxed pt-0.5">
                                <strong className="text-[#1C1917]">Rationale: </strong>
                                {claim.rationale}
                              </p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
