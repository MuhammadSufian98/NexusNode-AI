"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  GraduationCap,
  BookOpen,
  Microscope,
  Sparkles,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  AlertCircle,
  FileText,
  RefreshCw,
  LayoutGrid,
  Square,
  RotateCw,
  RotateCcw,
  Trash2,
  Layers,
  ListChecks,
  Lightbulb,
  Award,
  FlaskConical,
  AlertTriangle,
} from "lucide-react";
import toast from "react-hot-toast";
import { documentsApi } from "@/services/documentsApi";
import { triggerNexoReaction } from "@/lib/nexoEvents";
import {
  exportStudioToPdf,
  exportStudioMarkdown,
  exportFlashcardsCsv,
} from "./studioExporters";

const PERSONA_TABS = [
  { id: "student", label: "Student", icon: GraduationCap },
  { id: "teacher", label: "Teacher", icon: BookOpen },
  { id: "researcher", label: "Researcher", icon: Microscope },
];

const ROLE_MODES = {
  student: [
    { id: "flashcards", label: "Active-Recall Flashcards" },
    { id: "practice_quiz", label: "Self-Grading Quiz" },
    { id: "concept_guide", label: "Concept Study Guide" },
  ],
  teacher: [
    { id: "exam_paper", label: "Full Exam Paper" },
    { id: "rubric_bank", label: "Question & Rubric Bank" },
  ],
  researcher: [
    { id: "literature_synthesis", label: "Cross-Paper Literature Synthesis" },
    { id: "limitations_matrix", label: "Limitations & Research Gaps Matrix" },
  ],
};

const LIBRARY_FILTERS = {
  student: [
    { id: "all", label: "All" },
    { id: "flashcards", label: "Flashcards" },
    { id: "practice_quiz", label: "Practice Quizzes" },
    { id: "concept_guide", label: "Concept Guides" },
  ],
  teacher: [
    { id: "all", label: "All" },
    { id: "exam_paper", label: "Exam Papers" },
    { id: "rubric_bank", label: "Rubric Banks" },
  ],
  researcher: [
    { id: "all", label: "All" },
    { id: "literature_synthesis", label: "Literature Syntheses" },
    { id: "limitations_matrix", label: "Limitations Matrices" },
  ],
};

const MODE_BADGES = {
  flashcards: {
    label: "FLASHCARDS",
    icon: Layers,
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  practice_quiz: {
    label: "QUIZ",
    icon: ListChecks,
    cls: "bg-[#D95D39]/10 text-[#D95D39] border-[#D95D39]/25",
  },
  concept_guide: {
    label: "CONCEPT GUIDE",
    icon: Lightbulb,
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  exam_paper: {
    label: "EXAM PAPER",
    icon: GraduationCap,
    cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  rubric_bank: {
    label: "RUBRIC BANK",
    icon: Award,
    cls: "bg-violet-50 text-violet-700 border-violet-200",
  },
  literature_synthesis: {
    label: "SYNTHESIS",
    icon: FlaskConical,
    cls: "bg-slate-100 text-slate-700 border-slate-200",
  },
  limitations_matrix: {
    label: "LIMITATIONS",
    icon: AlertTriangle,
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

const DIFFICULTIES = ["Easy", "Medium", "Hard", "Mixed"];
const COUNT_PRESETS = [5, 10, 15, 20];
const TEACHER_QUESTION_TYPES = ["MCQs", "Short Answer", "Analytical Essay"];
const RESEARCHER_DEPTHS = ["Concise", "Comprehensive"];

function resolveInitialPersona(user) {
  const raw = String(user?.ragPreferences?.domainRole || "").trim().toLowerCase();
  if (raw.includes("teacher") || raw.includes("educator") || raw.includes("professor")) {
    return "teacher";
  }
  if (raw.includes("research")) {
    return "researcher";
  }
  return "student";
}

function formatRelativeTime(iso) {
  if (!iso) return "Just now";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "Recent";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function normalizeStudioArtifact(raw) {
  if (!raw) return null;
  const base = raw?.data?.data ?? raw?.data ?? raw;
  const inner = base?.payload && typeof base.payload === "object" ? base.payload : base;
  return {
    ...base,
    ...inner,
    artifactId: base.artifactId || base._id || inner.artifactId,
    role: inner.role || base.role,
    mode: inner.mode || base.mode,
    title: inner.title || base.title,
  };
}

function normalizeStudioPayload(
  raw,
  fallbackRole = "student",
  fallbackMode = "flashcards",
  isCachedDefault = true
) {
  const payload = normalizeStudioArtifact(raw) || {};
  const mode = payload.mode || fallbackMode;
  const role = (payload.role || payload.persona || fallbackRole).toLowerCase();

  const rawItems = Array.isArray(payload.items)
    ? payload.items
    : Array.isArray(payload.questions)
    ? payload.questions
    : Array.isArray(payload.flashcards)
    ? payload.flashcards
    : [];

  const items = rawItems.map((item, idx) => ({
    id: item.id || item._id || `item_${idx}`,
    front: item.front || item.question || item.term || "",
    back: item.back || item.answer || item.definition || "",
    hint: item.hint || "",
    quoteSnippet: item.quoteSnippet || item.quote || item.snippet || "",
    type: item.type || (Array.isArray(item.options) && item.options.length > 0 ? "MCQ" : "Short Answer"),
    difficulty: item.difficulty || payload.difficulty || "Medium",
    marks:
      Number(item.marks) ||
      (item.type === "Analytical Essay" || item.type === "Analytical"
        ? 10
        : item.type === "Short Answer"
        ? 5
        : 2),
    question: item.question || item.prompt || item.front || "",
    options: Array.isArray(item.options) ? item.options : [],
    correctIndex:
      typeof item.correctIndex === "number"
        ? item.correctIndex
        : typeof item.answerIndex === "number"
        ? item.answerIndex
        : 0,
    modelAnswer: item.modelAnswer || item.answerKey || item.answer || "",
    gradingRubric: item.gradingRubric || item.rubric || "",
    explanation: item.explanation || item.rationale || "",
    category: item.category || "",
    claim: item.claim || item.issue || item.title || item.limitation || "",
    issue: item.issue || "",
    evidenceQuote: item.evidenceQuote || item.evidence || item.detail || item.gap || item.description || "",
    futureDirection: item.futureDirection || "",
    documentId: item.documentId || null,
    documentName: item.documentName || item.fileName || "Document",
    page: Number(item.page ?? item.pageNumber ?? item.pageStart ?? 1) || 1,
  }));

  const rawConcepts = Array.isArray(payload.keyConcepts) ? payload.keyConcepts : [];
  const keyConcepts = rawConcepts.map((c, idx) => ({
    id: c.id || `kc_${idx}`,
    term: c.term || c.title || c.name || `Concept ${idx + 1}`,
    explanation: c.explanation || c.detail || c.description || "",
    example: c.example || "",
    documentId: c.documentId || null,
    documentName: c.documentName || c.fileName || "Document",
    page: Number(c.page ?? c.pageNumber ?? 1) || 1,
  }));

  const rawThemes = Array.isArray(payload.thematicFindings) ? payload.thematicFindings : [];
  const thematicFindings = rawThemes.map((t, idx) => ({
    id: t.id || `tf_${idx}`,
    theme: t.theme || t.heading || t.title || t.text || `Finding ${idx + 1}`,
    synthesis: t.synthesis || t.detail || t.explanation || t.summary || t.description || "",
    quoteSnippet: t.quoteSnippet || t.quote || "",
    documentId: t.documentId || null,
    documentName: t.documentName || t.fileName || "Document",
    page: Number(t.page ?? t.pageNumber ?? 1) || 1,
  }));

  const rawMethods = Array.isArray(payload.methodologyComparison)
    ? payload.methodologyComparison
    : [];
  const methodologyComparison = rawMethods.map((m, idx) => ({
    id: m.id || `mc_${idx}`,
    aspect: m.aspect || m.paper || m.documentName || m.title || `Study ${idx + 1}`,
    detail: m.detail || m.comparison || m.methodology || m.approach || m.summary || "",
    strengths: m.strengths || "",
    limitations: m.limitations || "",
    documentId: m.documentId || null,
    documentName: m.documentName || m.paper || m.fileName || "Document",
    page: Number(m.page ?? m.pageNumber ?? 1) || 1,
  }));

  const derivedNames = Array.from(
    new Set(
      [
        ...(Array.isArray(payload.documentNames) ? payload.documentNames : []),
        ...(Array.isArray(payload.sources)
          ? payload.sources.map((s) => (typeof s === "string" ? s : s?.name || s?.documentName))
          : []),
        ...items.map((i) => i.documentName),
        ...keyConcepts.map((c) => c.documentName),
        ...thematicFindings.map((f) => f.documentName),
      ].filter((n) => n && n !== "Document")
    )
  );

  const itemCount =
    items.length ||
    keyConcepts.length ||
    thematicFindings.length ||
    methodologyComparison.length ||
    0;

  return {
    id: payload.id || payload._id || payload.artifactId || `artifact_${Date.now()}`,
    artifactId: payload.artifactId || payload._id || payload.id,
    role,
    mode,
    title: payload.title || "",
    difficulty: payload.difficulty || "",
    instructions: payload.instructions || "",
    totalMarks: payload.totalMarks || null,
    summary: payload.summary || payload.overview || "",
    executiveAbstract:
      payload.executiveAbstract || payload.executiveSummary || payload.abstract || "",
    documentCount:
      Number(payload.documentCount) ||
      (Array.isArray(payload.documentIds) ? payload.documentIds.length : 0) ||
      derivedNames.length ||
      1,
    documentIds: Array.isArray(payload.documentIds) ? payload.documentIds : [],
    documentNames: derivedNames,
    itemCount,
    isCached:
      typeof payload.cached === "boolean"
        ? payload.cached
        : typeof payload.isCached === "boolean"
        ? payload.isCached
        : isCachedDefault,
    updatedAt: payload.updatedAt || payload.createdAt || new Date().toISOString(),
    items,
    keyConcepts,
    thematicFindings,
    methodologyComparison,
  };
}

export default function StudyExamStudio({
  readyDocuments = [],
  user = null,
  onJumpToPage,
}) {
  const initialPersona = useMemo(() => resolveInitialPersona(user), [user]);
  const [persona, setPersona] = useState(initialPersona);
  const [mode, setMode] = useState(() => ROLE_MODES[initialPersona][0].id);

  // Role-specific parameters (unified custom count 3-30)
  const [difficulty, setDifficulty] = useState("Mixed");
  const [itemCount, setItemCount] = useState(10);
  const [teacherTypes, setTeacherTypes] = useState(["MCQs", "Short Answer"]);
  const [researchDepth, setResearchDepth] = useState("Comprehensive");
  const [topicFocus, setTopicFocus] = useState("");

  // Data source scope
  const [scopeMode, setScopeMode] = useState("all"); // "all" | "selected"
  const [selectedDocIds, setSelectedDocIds] = useState(() =>
    readyDocuments.map((d) => String(d.id || d._id))
  );

  // Saved library & active artifact
  const [historyItems, setHistoryItems] = useState([]);
  const [libraryFilter, setLibraryFilter] = useState("all");
  const [isLibraryOpen, setIsLibraryOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  // Interactive UI states
  const [showMarkingScheme, setShowMarkingScheme] = useState(false);
  const [flashcardView, setFlashcardView] = useState("single"); // "single" | "grid"
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSeconds, setQuizSeconds] = useState(0);

  const activeModeObj = useMemo(
    () => ROLE_MODES[persona].find((m) => m.id === mode) || ROLE_MODES[persona][0],
    [persona, mode]
  );

  const roleHistory = useMemo(
    () => historyItems.filter((h) => h.role === persona),
    [historyItems, persona]
  );

  const filteredHistory = useMemo(() => {
    if (libraryFilter === "all") return roleHistory;
    return roleHistory.filter((h) => h.mode === libraryFilter);
  }, [roleHistory, libraryFilter]);

  // Fetch saved studio history on mount
  useEffect(() => {
    let active = true;
    documentsApi
      .fetchStudyStudioHistory()
      .then((res) => {
        if (!active) return;
        const raw = res?.data?.data ?? res?.data ?? res;
        const list = Array.isArray(raw)
          ? raw
          : Array.isArray(raw?.history)
          ? raw.history
          : Array.isArray(raw?.artifacts)
          ? raw.artifacts
          : [];
        const normalized = list
          .map((entry) =>
            normalizeStudioPayload(entry, entry?.role || initialPersona, entry?.mode, true)
          )
          .filter(Boolean);
        setHistoryItems(normalized);
        const firstForRole = normalized.find((h) => h.role === initialPersona);
        if (firstForRole) {
          setResult(firstForRole);
          if (ROLE_MODES[initialPersona].some((m) => m.id === firstForRole.mode)) {
            setMode(firstForRole.mode);
          }
        }
      })
      .catch(() => {
        // Non-fatal if history endpoint has no records yet
      });
    return () => {
      active = false;
    };
  }, [initialPersona]);

  const handlePersonaChange = (nextPersona) => {
    setPersona(nextPersona);
    setLibraryFilter("all");
    const defaultMode = ROLE_MODES[nextPersona][0].id;
    setMode(defaultMode);
    setError("");
    setCardIndex(0);
    setIsFlipped(false);
    setQuizAnswers({});
    setQuizSeconds(0);

    const latestForRole = historyItems.find((h) => h.role === nextPersona) || null;
    setResult(latestForRole);
    if (
      latestForRole &&
      ROLE_MODES[nextPersona].some((m) => m.id === latestForRole.mode)
    ) {
      setMode(latestForRole.mode);
    }
  };

  const handleSelectSavedArtifact = (artifact) => {
    if (!artifact) return;
    setResult(artifact);
    if (artifact.mode && ROLE_MODES[persona].some((m) => m.id === artifact.mode)) {
      setMode(artifact.mode);
    }
    setCardIndex(0);
    setIsFlipped(false);
    setQuizAnswers({});
    setQuizSeconds(0);
  };

  const handleDeleteSavedArtifact = async (e, artifact) => {
    e.stopPropagation();
    const targetId = artifact.artifactId || artifact.id;
    if (!targetId) return;
    try {
      await documentsApi.deleteStudyStudioArtifact(targetId);
      setHistoryItems((prev) =>
        prev.filter((h) => h.id !== artifact.id && h.artifactId !== targetId)
      );
      if (result?.id === artifact.id || result?.artifactId === targetId) {
        setResult(null);
      }
      toast.success("Saved artifact removed");
    } catch (err) {
      toast.error(err?.message || "Could not delete saved artifact");
    }
  };

  const effectiveDocIds = useMemo(() => {
    if (scopeMode === "all") {
      return readyDocuments.map((d) => String(d.id || d._id));
    }
    return selectedDocIds;
  }, [scopeMode, readyDocuments, selectedDocIds]);

  const scopeLabel = useMemo(() => {
    if (scopeMode === "all") return `All Vault PDFs (${readyDocuments.length})`;
    if (effectiveDocIds.length === 1) {
      const doc = readyDocuments.find(
        (d) => String(d.id || d._id) === effectiveDocIds[0]
      );
      return doc?.name || "1 PDF";
    }
    return `${effectiveDocIds.length} Selected PDFs`;
  }, [scopeMode, readyDocuments, effectiveDocIds]);

  // Flashcard keyboard shortcuts
  useEffect(() => {
    const activeMode = result?.mode || mode;
    if (
      activeMode !== "flashcards" ||
      flashcardView !== "single" ||
      !result?.items?.length
    ) {
      return;
    }
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setCardIndex((i) => Math.min(result.items.length - 1, i + 1));
        setIsFlipped(false);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCardIndex((i) => Math.max(0, i - 1));
        setIsFlipped(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [result, mode, flashcardView]);

  // Quiz timer
  useEffect(() => {
    const activeMode = result?.mode || mode;
    if (activeMode !== "practice_quiz" || !result?.items?.length) return;
    const allDone = result.items.every((q) => quizAnswers[q.id] !== undefined);
    if (allDone) return;
    const id = setInterval(() => setQuizSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [result, mode, quizAnswers]);

  const handleToggleTeacherType = (type) => {
    setTeacherTypes((prev) =>
      prev.includes(type)
        ? prev.length > 1
          ? prev.filter((t) => t !== type)
          : prev
        : [...prev, type]
    );
  };

  const clampCount = (val) => {
    const num = Number(val);
    if (Number.isNaN(num)) return 10;
    return Math.min(30, Math.max(3, Math.round(num)));
  };

  const handleGenerate = useCallback(
    async (forceRefresh = false) => {
      if (effectiveDocIds.length === 0) {
        toast.error("Please select at least one ready PDF.");
        return;
      }

      const clampedCount = clampCount(itemCount);
      setItemCount(clampedCount);
      setLoading(true);
      setError("");
      try {
        const reqPayload = {
          documentIds: effectiveDocIds,
          scope: scopeMode === "all" ? "all" : "specific",
          role: persona,
          persona,
          mode,
          difficulty: persona === "researcher" ? undefined : difficulty,
          questionTypes:
            persona === "teacher"
              ? teacherTypes
              : mode === "practice_quiz"
              ? ["MCQs"]
              : undefined,
          questionCount: persona === "researcher" ? undefined : clampedCount,
          depth: persona === "researcher" ? researchDepth.toLowerCase() : undefined,
          topicFocus: topicFocus.trim() || undefined,
          ...(forceRefresh ? { forceRefresh: true } : {}),
        };

        const response = await documentsApi.generateStudyStudio(reqPayload);
        const normalized = normalizeStudioPayload(response, persona, mode, false);
        setResult(normalized);
        setHistoryItems((prev) => [
          normalized,
          ...prev.filter((h) => h.id !== normalized.id),
        ]);
        setCardIndex(0);
        setIsFlipped(false);
        setQuizAnswers({});
        setQuizSeconds(0);
        triggerNexoReaction({
          mood: "celebrating",
          message: "Fresh study deck ready! Want to export it as PDF?",
        });
      } catch (err) {
        const msg = err?.message || "Failed to generate studio output.";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [
      effectiveDocIds,
      scopeMode,
      persona,
      mode,
      difficulty,
      teacherTypes,
      itemCount,
      researchDepth,
      topicFocus,
    ]
  );

  const quizScore = useMemo(() => {
    const qs = result?.items || [];
    let correct = 0;
    let answered = 0;
    qs.forEach((q) => {
      if (quizAnswers[q.id] !== undefined) {
        answered += 1;
        if (quizAnswers[q.id] === q.correctIndex) correct += 1;
      }
    });
    return { correct, answered, total: qs.length };
  }, [result?.items, quizAnswers]);

  const formatTime = (secs) =>
    `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;

  const renderedMode = result?.mode || mode;
  const renderedModeBadge =
    MODE_BADGES[renderedMode] || MODE_BADGES.exam_paper;
  const artifactTitle =
    result?.title ||
    (topicFocus.trim()
      ? `${activeModeObj.label}: ${topicFocus.trim()}`
      : activeModeObj.label);

  const contextPdfNames = useMemo(() => {
    if (result?.documentNames?.length > 0) return result.documentNames;
    if (result?.documentIds?.length > 0) {
      return result.documentIds
        .map(
          (id) =>
            readyDocuments.find((d) => String(d.id || d._id) === String(id))?.name
        )
        .filter(Boolean);
    }
    return readyDocuments
      .filter((d) => effectiveDocIds.includes(String(d.id || d._id)))
      .map((d) => d.name);
  }, [result, readyDocuments, effectiveDocIds]);

  const exportMeta = {
    title: artifactTitle,
    scopeLabel: contextPdfNames.length > 0 ? contextPdfNames.join(", ") : scopeLabel,
    role: persona,
    difficulty: result?.difficulty || difficulty,
    topicFocus,
  };

  const isPreviewRole =
    user?.email?.toLowerCase() === "demo@gmail.com" || persona !== initialPersona;
  const currentCard = result?.items?.[cardIndex] || null;

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-0 w-full overflow-hidden bg-[#FAF9F6] text-[#1C1917] rounded-2xl border border-[#E6E2DA]">
      {/* LEFT CONFIGURATION RAIL */}
      <aside className="w-full lg:w-[340px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E6E2DA] bg-[#F5F3EE]/70 p-5 overflow-y-auto custom-scrollbar flex flex-col justify-between gap-5">
        <div className="space-y-5">
          {/* 1. Persona Role Tabs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                Persona Lens
              </span>
              {isPreviewRole && (
                <span className="px-2 py-0.5 rounded-full bg-[#D95D39]/10 border border-[#D95D39]/25 font-mono text-[9px] font-semibold text-[#D95D39]">
                  Preview Role
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#EBE6DC]/70 border border-[#E6E2DA]">
              {PERSONA_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = persona === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handlePersonaChange(tab.id)}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "bg-white text-[#D95D39] border border-[#E6E2DA] shadow-2xs"
                        : "text-[#57534E] hover:text-[#1C1917] border border-transparent"
                    }`}
                  >
                    <Icon size={12} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Role-Specific Mode & Parameter Controls */}
          <div className="space-y-3 pt-1 border-t border-[#E6E2DA]">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
              {persona === "student"
                ? "Study Mode"
                : persona === "teacher"
                ? "Assessment Format"
                : "Research Workflow"}
            </span>
            <div className="space-y-1.5">
              {ROLE_MODES[persona].map((m) => {
                const isActive = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      isActive
                        ? "bg-white border-[#D95D39] text-[#D95D39] font-semibold shadow-2xs"
                        : "bg-white/60 hover:bg-white border-[#E6E2DA] text-[#1C1917]"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {persona !== "researcher" && (
              <>
                <div className="space-y-1.5 pt-1">
                  <label className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                    Difficulty {persona === "teacher" ? "Tier" : ""}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDifficulty(d)}
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer ${
                          difficulty === d
                            ? "bg-[#D95D39] text-white border-[#D95D39]"
                            : "bg-white text-[#57534E] border-[#E6E2DA] hover:text-[#1C1917]"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                {persona === "teacher" && (
                  <div className="space-y-1.5">
                    <label className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                      Question Types
                    </label>
                    <div className="space-y-1">
                      {TEACHER_QUESTION_TYPES.map((qt) => (
                        <label
                          key={qt}
                          className="flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={teacherTypes.includes(qt)}
                            onChange={() => handleToggleTeacherType(qt)}
                            className="accent-[#D95D39]"
                          />
                          <span>{qt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Preset Pills (5, 10, 15, 20) + Custom Number Input (3–30) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                      {persona === "teacher" ? "Question Count" : "Item / Card Count"}
                    </label>
                    <span className="font-mono text-[10px] text-[#8C857B]">
                      3–30
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="grid grid-cols-4 gap-1 flex-1">
                      {COUNT_PRESETS.map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setItemCount(cnt)}
                          className={`py-1.5 rounded-lg border font-mono text-xs font-semibold cursor-pointer transition-colors ${
                            Number(itemCount) === cnt
                              ? "bg-[#D95D39] text-white border-[#D95D39]"
                              : "bg-white text-[#57534E] border-[#E6E2DA] hover:text-[#1C1917]"
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={3}
                      max={30}
                      value={itemCount}
                      onChange={(e) => setItemCount(e.target.value)}
                      onBlur={(e) => setItemCount(clampCount(e.target.value))}
                      aria-label="Custom count (3 to 30)"
                      className="w-14 py-1.5 px-2 rounded-lg bg-white border border-[#E6E2DA] focus:border-[#D95D39] font-mono text-xs font-semibold text-center text-[#1C1917] outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            {persona === "researcher" && (
              <div className="space-y-1.5 pt-1">
                <label className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Depth
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {RESEARCHER_DEPTHS.map((dp) => (
                    <button
                      key={dp}
                      type="button"
                      onClick={() => setResearchDepth(dp)}
                      className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        researchDepth === dp
                          ? "bg-[#D95D39] text-white border-[#D95D39]"
                          : "bg-white text-[#57534E] border-[#E6E2DA]"
                      }`}
                    >
                      {dp}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <label className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                {persona === "researcher"
                  ? "Research Question / Focus"
                  : "Topic Focus (Optional)"}
              </label>
              <input
                type="text"
                value={topicFocus}
                onChange={(e) => setTopicFocus(e.target.value)}
                placeholder={
                  persona === "researcher"
                    ? "e.g. Compare methodology limitations..."
                    : "e.g. Chapter 4, Attention Mechanisms..."
                }
                className="w-full px-3 py-2 text-xs bg-white border border-[#E6E2DA] focus:border-[#D95D39] rounded-xl outline-none text-[#1C1917] placeholder-[#8C857B]"
              />
            </div>
          </div>

          {/* 3. Data Source Selector */}
          <div className="space-y-2 pt-2 border-t border-[#E6E2DA]">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
              Data Source
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EBE6DC]/70 border border-[#E6E2DA]">
              <button
                type="button"
                onClick={() => setScopeMode("all")}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  scopeMode === "all"
                    ? "bg-white text-[#D95D39] border border-[#E6E2DA] shadow-2xs"
                    : "text-[#57534E] hover:text-[#1C1917]"
                }`}
              >
                All Vault PDFs ({readyDocuments.length})
              </button>
              <button
                type="button"
                onClick={() => setScopeMode("selected")}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  scopeMode === "selected"
                    ? "bg-white text-[#D95D39] border border-[#E6E2DA] shadow-2xs"
                    : "text-[#57534E] hover:text-[#1C1917]"
                }`}
              >
                Selected PDFs
              </button>
            </div>

            {persona === "researcher" && scopeMode === "all" && (
              <p className="text-[11px] leading-relaxed text-[#57534E] bg-white/80 border border-[#E6E2DA] rounded-xl px-2.5 py-2">
                <strong className="text-[#D95D39]">Tip:</strong> Select 2–3 related research papers (e.g., Attention Is All You Need + RAG Survey + Self-RAG) for the sharpest cross-paper synthesis.
              </p>
            )}

            {scopeMode === "selected" && (
              <div className="max-h-36 overflow-y-auto custom-scrollbar space-y-1 p-2 rounded-xl bg-white border border-[#E6E2DA]">
                {readyDocuments.map((doc) => {
                  const id = String(doc.id || doc._id);
                  const checked = selectedDocIds.includes(id);
                  return (
                    <label
                      key={id}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-[#FAF9F6] text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedDocIds((prev) =>
                              prev.includes(id)
                                ? prev.filter((x) => x !== id)
                                : [...prev, id]
                            )
                          }
                          className="accent-[#D95D39]"
                        />
                        <span className="truncate text-[11px] font-medium text-[#1C1917]">
                          {doc.name}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-[#8C857B] shrink-0">
                        {doc.pages || 1}p
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 4. Primary Action Button */}
        <button
          type="button"
          disabled={loading || effectiveDocIds.length === 0}
          onClick={() => handleGenerate(false)}
          className="w-full bg-[#D95D39] hover:bg-[#C24E2C] text-white font-medium rounded-xl py-2.5 px-4 text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 shrink-0"
        >
          {loading ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              <span>Generating…</span>
            </>
          ) : (
            <>
              <Sparkles size={14} />
              <span>Generate {activeModeObj.label}</span>
            </>
          )}
        </button>
      </aside>

      {/* RIGHT EDITORIAL OUTPUT CANVAS */}
      <main className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-[#FAF9F6]">
        {/* Sticky Top Action & Export Bar */}
        <header className="h-14 shrink-0 border-b border-[#E6E2DA] bg-white/80 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-xs sm:text-sm font-semibold text-[#1C1917] truncate">
              {artifactTitle}
            </h1>
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E2DA] font-mono text-[10px] text-[#57534E] shrink-0">
              {scopeLabel}
            </span>
            {renderedMode === "practice_quiz" && result?.items?.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] font-mono text-[10px] font-semibold shrink-0">
                <Clock size={11} />
                <span>{formatTime(quizSeconds)}</span>
              </span>
            )}
          </div>

          {result && (
            <div className="flex items-center gap-2 flex-wrap justify-end">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleGenerate(true)}
                title="Regenerate with fresh pass"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-semibold text-[#1C1917] cursor-pointer disabled:opacity-45"
              >
                <RefreshCw
                  size={12}
                  className={`text-[#D95D39] ${loading ? "animate-spin" : ""}`}
                />
                <span>Regenerate</span>
              </button>

              {persona === "teacher" && result.items.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowMarkingScheme((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                      showMarkingScheme
                        ? "bg-[#D95D39]/10 border-[#D95D39]/40 text-[#D95D39]"
                        : "bg-white hover:bg-[#F5F2EB] border-[#E6E2DA] text-[#1C1917]"
                    }`}
                  >
                    {showMarkingScheme ? <EyeOff size={12} /> : <Eye size={12} />}
                    <span className="hidden md:inline">
                      {showMarkingScheme ? "Hide Marking Scheme" : "Show Marking Scheme"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await exportStudioToPdf(result, {
                        ...exportMeta,
                        includeAnswers: false,
                      });
                      toast.success("Student Paper PDF downloaded");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-semibold text-[#1C1917] cursor-pointer"
                  >
                    <Download size={12} />
                    <span>Student Paper (PDF)</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await exportStudioToPdf(result, {
                        ...exportMeta,
                        includeAnswers: true,
                      });
                      toast.success("Teacher Key & Rubric PDF downloaded");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Download size={12} />
                    <span>Teacher Key &amp; Rubric (PDF)</span>
                  </button>
                </>
              )}

              {persona === "student" && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await exportStudioToPdf(result, {
                        ...exportMeta,
                        includeAnswers: true,
                      });
                      toast.success("Study Sheet PDF downloaded");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Download size={12} />
                    <span>Export Study Sheet (PDF)</span>
                  </button>
                  {renderedMode === "flashcards" && result.items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        exportFlashcardsCsv(result.items, exportMeta);
                        toast.success("Flashcards CSV downloaded");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-semibold text-[#1C1917] cursor-pointer"
                    >
                      <Download size={12} />
                      <span>Flashcards CSV</span>
                    </button>
                  )}
                </>
              )}

              {persona === "researcher" && (
                <button
                  type="button"
                  onClick={async () => {
                    await exportStudioToPdf(result, {
                      ...exportMeta,
                      includeAnswers: true,
                    });
                    toast.success("Literature Brief PDF downloaded");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Download size={12} />
                  <span>Export Literature Brief (PDF)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  exportStudioMarkdown(result, exportMeta);
                  toast.success("Markdown downloaded");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-semibold text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                <FileText size={12} />
                <span>Markdown (.md)</span>
              </button>
            </div>
          )}
        </header>

        {/* Categorized Saved Library Strip (Filtered Strictly by Active Role) */}
        {roleHistory.length > 0 && (
          <section className="shrink-0 border-b border-[#E6E2DA] bg-[#F5F3EE]/60 px-4 sm:px-6 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsLibraryOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  {isLibraryOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  <span>Saved Library ({roleHistory.length})</span>
                </button>

                {isLibraryOpen && (
                  <div className="flex items-center gap-1 flex-wrap">
                    {LIBRARY_FILTERS[persona].map((flt) => {
                      const count =
                        flt.id === "all"
                          ? roleHistory.length
                          : roleHistory.filter((h) => h.mode === flt.id).length;
                      const isActive = libraryFilter === flt.id;
                      return (
                        <button
                          key={flt.id}
                          type="button"
                          onClick={() => setLibraryFilter(flt.id)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
                            isActive
                              ? "bg-white text-[#D95D39] border-[#D95D39]/40 shadow-2xs"
                              : "bg-transparent text-[#57534E] border-transparent hover:bg-white/60"
                          }`}
                        >
                          {flt.label} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {isLibraryOpen && (
              <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {filteredHistory.map((item) => {
                  const badge = MODE_BADGES[item.mode] || MODE_BADGES.exam_paper;
                  const BadgeIcon = badge.icon;
                  const isSelected =
                    result?.id === item.id ||
                    (item.artifactId && result?.artifactId === item.artifactId);
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectSavedArtifact(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectSavedArtifact(item);
                        }
                      }}
                      className={`group relative min-w-[230px] max-w-[270px] shrink-0 rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer text-left ${
                        isSelected
                          ? "bg-[#FFF8F5] border-[#D95D39] ring-1 ring-[#D95D39]/30"
                          : "bg-white border-[#E6E2DA] hover:border-[#D95D39]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border font-mono text-[9px] font-bold ${badge.cls}`}
                        >
                          <BadgeIcon size={10} />
                          <span>{badge.label}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSavedArtifact(e, item)}
                          title="Delete saved artifact"
                          aria-label="Delete saved artifact"
                          className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1 rounded-md text-[#8C857B] hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                      <p className="text-xs font-medium text-[#1C1917] line-clamp-1 mt-1.5">
                        {item.title || activeModeObj.label}
                      </p>
                      <p className="font-mono text-[10px] text-[#8C857B] mt-1 truncate">
                        {item.itemCount} items • {item.documentCount} PDFs •{" "}
                        {formatRelativeTime(item.updatedAt)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Paper-Sheet Scroll Area */}
        <div
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-6 sm:p-8"
          data-lenis-prevent
        >
          <div className="max-w-4xl mx-auto bg-white border border-[#E6E2DA] rounded-2xl shadow-[0_2px_12px_rgba(28,25,23,0.04)] p-6 sm:p-8 min-h-[420px]">
            {loading ? (
              <div className="h-[360px] flex flex-col items-center justify-center gap-3 text-[#57534E]">
                <Loader2 size={24} className="animate-spin text-[#D95D39]" />
                <p className="font-mono text-xs">
                  Composing {activeModeObj.label} from {scopeLabel}…
                </p>
              </div>
            ) : error && !result ? (
              <div className="h-[360px] flex flex-col items-center justify-center gap-2 text-center">
                <AlertCircle size={22} className="text-[#D95D39]" />
                <p className="text-xs font-semibold text-[#1C1917]">{error}</p>
              </div>
            ) : !result ? (
              <div className="h-[360px] flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D95D39]">
                  {persona} Workbench
                </span>
                <h2 className="text-lg font-semibold text-[#1C1917] tracking-tight">
                  {persona === "student"
                    ? "Active Recall & Concept Mastery"
                    : persona === "teacher"
                    ? "Grounded Assessment & Rubric Authoring"
                    : "Cross-Paper Synthesis & Gap Analysis"}
                </h2>
                <p className="text-xs leading-relaxed text-[#57534E]">
                  {persona === "student"
                    ? "Configure your difficulty and item count on the left to generate flashcards, self-grading quizzes, or a concise study guide."
                    : persona === "teacher"
                    ? "Select question types and difficulty tier to author a printable exam paper alongside a page-cited answer key and grading rubric."
                    : "Synthesize findings and surface methodology limitations or research gaps across your selected vault PDFs."}
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Active Context Editorial Header */}
                <div className="pb-4 border-b border-[#E6E2DA] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E2DA] font-mono text-[10px] font-bold uppercase text-[#1C1917]">
                        {result.role || persona}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold ${renderedModeBadge.cls}`}
                      >
                        {renderedModeBadge.label}
                      </span>
                      {result.difficulty && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF9F6] border border-[#E6E2DA] font-mono text-[10px] text-[#57534E]">
                          {result.difficulty}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[#8C857B]">
                      {result.isCached ? "Cached" : "Freshly Generated"} •{" "}
                      {formatRelativeTime(result.updatedAt)}
                    </span>
                  </div>

                  {contextPdfNames.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {contextPdfNames.slice(0, 6).map((name, i) => (
                        <span
                          key={`${name}-${i}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E6E2DA] text-[10px] font-medium text-[#57534E]"
                        >
                          <FileText size={10} className="text-[#D95D39]" />
                          <span className="truncate max-w-[180px]">{name}</span>
                        </span>
                      ))}
                      {contextPdfNames.length > 6 && (
                        <span className="font-mono text-[10px] text-[#8C857B]">
                          +{contextPdfNames.length - 6} more
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* MODE-SPECIFIC CONTENT */}
                {renderedMode === "flashcards" ? (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#57534E]">
                        {result.items.length} Active-Recall Cards
                      </span>
                      <div className="inline-flex items-center p-0.5 rounded-xl bg-[#F5F2EB] border border-[#E6E2DA]">
                        <button
                          type="button"
                          onClick={() => setFlashcardView("single")}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            flashcardView === "single"
                              ? "bg-white text-[#D95D39] border border-[#E6E2DA] shadow-2xs"
                              : "text-[#57534E]"
                          }`}
                        >
                          <Square size={11} />
                          <span>Interactive Flip Deck</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFlashcardView("grid")}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            flashcardView === "grid"
                              ? "bg-white text-[#D95D39] border border-[#E6E2DA] shadow-2xs"
                              : "text-[#57534E]"
                          }`}
                        >
                          <LayoutGrid size={11} />
                          <span>Study Sheet View</span>
                        </button>
                      </div>
                    </div>

                    {result.items.length === 0 ? (
                      <p className="text-xs text-[#8C857B] text-center py-12">
                        No flashcards returned for this selection. Try clicking Regenerate.
                      </p>
                    ) : flashcardView === "grid" ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {result.items.map((fc, idx) => (
                          <div
                            key={fc.id}
                            className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-bold text-[#D95D39]">
                                Card {idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => onJumpToPage?.(fc.page, fc.documentId)}
                                className="px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold cursor-pointer"
                              >
                                [{fc.documentName} • Page {fc.page}]
                              </button>
                            </div>
                            <p className="text-xs font-bold text-[#1C1917]">{fc.front}</p>
                            <p className="text-xs text-[#44403C] leading-relaxed pt-1 border-t border-[#E6E2DA]">
                              {fc.back}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      currentCard && (
                        <div className="max-w-xl mx-auto space-y-4 py-2">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs text-[#57534E]">
                              <span className="font-mono font-semibold">
                                Card {cardIndex + 1} / {result.items.length}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onJumpToPage?.(currentCard.page, currentCard.documentId)
                                }
                                className="px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold cursor-pointer"
                              >
                                [{currentCard.documentName} • Page {currentCard.page}]
                              </button>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#F5F2EB] overflow-hidden">
                              <div
                                className="h-full bg-[#D95D39] transition-all duration-300"
                                style={{
                                  width: `${Math.round(
                                    ((cardIndex + 1) / result.items.length) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>

                          <div
                            onClick={() => setIsFlipped((prev) => !prev)}
                            style={{ perspective: "1000px" }}
                            className="h-64 cursor-pointer"
                          >
                            <div
                              style={{
                                transformStyle: "preserve-3d",
                                transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
                              }}
                              className="relative w-full h-full transition-transform duration-500"
                            >
                              <div
                                style={{ backfaceVisibility: "hidden" }}
                                className="absolute inset-0 bg-[#FAF9F6] border border-[#E6E2DA] rounded-2xl p-6 flex flex-col justify-between"
                              >
                                <span className="font-mono text-[10px] uppercase tracking-wider text-[#D95D39] font-semibold">
                                  Prompt
                                </span>
                                <div className="space-y-2">
                                  <p className="text-base font-semibold text-[#1C1917] leading-relaxed">
                                    {currentCard.front}
                                  </p>
                                  {currentCard.hint && (
                                    <p className="text-xs text-[#57534E] italic">
                                      Hint: {currentCard.hint}
                                    </p>
                                  )}
                                </div>
                                <span className="text-[11px] text-[#8C857B]">
                                  Space or click to flip
                                </span>
                              </div>
                              <div
                                style={{
                                  backfaceVisibility: "hidden",
                                  transform: "rotateY(180deg)",
                                }}
                                className="absolute inset-0 bg-white border-2 border-[#D95D39] rounded-2xl p-6 flex flex-col justify-between"
                              >
                                <span className="font-mono text-[10px] uppercase tracking-wider text-[#D95D39] font-semibold">
                                  Answer
                                </span>
                                <div className="space-y-2 overflow-y-auto">
                                  <p className="text-sm text-[#1C1917] leading-relaxed">
                                    {currentCard.back}
                                  </p>
                                  {currentCard.quoteSnippet && (
                                    <p className="text-[11px] text-[#57534E] border-l-2 border-[#D95D39]/40 pl-2.5 italic">
                                      “{currentCard.quoteSnippet}”
                                    </p>
                                  )}
                                </div>
                                <span className="text-[11px] text-[#8C857B]">
                                  Space or click to flip back
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={cardIndex === 0}
                              onClick={() => {
                                setCardIndex((i) => Math.max(0, i - 1));
                                setIsFlipped(false);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                            >
                              <ChevronLeft size={13} />
                              <span>Prev</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsFlipped((prev) => !prev)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#F5F2EB] text-xs font-semibold text-[#1C1917] cursor-pointer"
                            >
                              <RotateCw size={12} className="text-[#D95D39]" />
                              <span>Flip</span>
                            </button>
                            <button
                              type="button"
                              disabled={cardIndex >= result.items.length - 1}
                              onClick={() => {
                                setCardIndex((i) =>
                                  Math.min(result.items.length - 1, i + 1)
                                );
                                setIsFlipped(false);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D95D39] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                            >
                              <span>Next</span>
                              <ChevronRight size={13} />
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                ) : renderedMode === "practice_quiz" ? (
                  <div className="space-y-6">
                    <div className="space-y-2 pb-4 border-b border-[#E6E2DA]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#57534E]">
                          Answered {quizScore.answered} / {quizScore.total}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs font-bold text-[#D95D39]">
                            Score: {quizScore.correct} / {quizScore.total}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setQuizAnswers({});
                              setQuizSeconds(0);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF9F6] hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-semibold text-[#1C1917] cursor-pointer"
                          >
                            <RotateCcw size={11} />
                            <span>Reset Quiz</span>
                          </button>
                        </div>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#F5F2EB] overflow-hidden">
                        <div
                          className="h-full bg-[#D95D39] transition-all duration-300"
                          style={{
                            width: `${
                              quizScore.total > 0
                                ? Math.round((quizScore.answered / quizScore.total) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>

                    {result.items.map((q, idx) => {
                      const chosen = quizAnswers[q.id];
                      const isAnswered = chosen !== undefined;
                      return (
                        <div
                          key={q.id}
                          className="pb-6 border-b border-[#E6E2DA] last:border-b-0 last:pb-0 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-semibold text-[#1C1917] leading-snug">
                              {idx + 1}. {q.question}
                            </p>
                            <button
                              type="button"
                              onClick={() => onJumpToPage?.(q.page, q.documentId)}
                              className="px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold shrink-0 cursor-pointer"
                            >
                              [{q.documentName} • Page {q.page}]
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            {q.options.map((opt, optIdx) => {
                              const isSelected = chosen === optIdx;
                              const isCorrect = optIdx === q.correctIndex;
                              let cls =
                                "bg-[#FAF9F6] hover:bg-[#F5F2EB] border-[#E6E2DA] text-[#1C1917]";
                              if (isAnswered) {
                                if (isCorrect) cls = "bg-emerald-50 border-emerald-300 text-emerald-900";
                                else if (isSelected) cls = "bg-rose-50 border-rose-300 text-rose-900";
                              }
                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  onClick={() =>
                                    setQuizAnswers((prev) => ({
                                      ...prev,
                                      [q.id]: optIdx,
                                    }))
                                  }
                                  className={`w-full text-left flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs cursor-pointer ${cls}`}
                                >
                                  <span>{opt}</span>
                                  {isAnswered && isCorrect && (
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                  )}
                                  {isAnswered && isSelected && !isCorrect && (
                                    <XCircle size={14} className="text-rose-600 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {isAnswered && q.explanation && (
                            <p className="text-xs text-[#44403C] bg-[#FAF9F6] border border-[#E6E2DA] rounded-xl p-3">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : renderedMode === "concept_guide" ? (
                  <div className="space-y-6">
                    {result.summary && (
                      <div className="space-y-2 pb-5 border-b border-[#E6E2DA]">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D95D39]">
                          Concept Overview
                        </span>
                        <p className="text-sm leading-relaxed text-[#44403C]">
                          {result.summary}
                        </p>
                      </div>
                    )}
                    {(result.keyConcepts.length > 0 ? result.keyConcepts : result.items).map(
                      (c, idx) => (
                        <div
                          key={c.id || idx}
                          className="pb-5 border-b border-[#E6E2DA] last:border-b-0 last:pb-0 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-sm font-bold text-[#1C1917]">
                              {idx + 1}. {c.term || c.front || c.claim || "Concept"}
                            </h3>
                            <button
                              type="button"
                              onClick={() => onJumpToPage?.(c.page, c.documentId)}
                              className="px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold shrink-0 cursor-pointer"
                            >
                              [{c.documentName} • Page {c.page}]
                            </button>
                          </div>
                          <p className="text-xs sm:text-sm text-[#44403C] leading-relaxed">
                            {c.explanation || c.back || c.evidenceQuote}
                          </p>
                          {c.example && (
                            <p className="text-xs text-[#57534E] bg-[#FAF9F6] border border-[#E6E2DA] rounded-xl p-2.5">
                              <strong className="text-[#1C1917]">Example: </strong>
                              {c.example}
                            </p>
                          )}
                        </div>
                      )
                    )}
                  </div>
                ) : renderedMode === "exam_paper" || renderedMode === "rubric_bank" ? (
                  <div className="space-y-6">
                    {(result.instructions || result.totalMarks) && (
                      <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-1">
                        {result.totalMarks && (
                          <p className="font-mono text-xs font-bold text-[#D95D39]">
                            Total Marks: {result.totalMarks}
                          </p>
                        )}
                        {result.instructions && (
                          <p className="text-xs text-[#44403C] leading-relaxed">
                            {result.instructions}
                          </p>
                        )}
                      </div>
                    )}
                    {result.items.map((q, idx) => (
                      <div
                        key={q.id}
                        className="pb-6 border-b border-[#E6E2DA] last:border-b-0 last:pb-0 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-[#1C1917] leading-snug">
                            Q{idx + 1}. {q.question}
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E2DA] font-mono text-[10px] font-semibold text-[#57534E] shrink-0">
                            {q.marks}m • {q.difficulty}
                          </span>
                        </div>
                        {q.options.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, optIdx) => {
                              const isCorrect =
                                showMarkingScheme && optIdx === q.correctIndex;
                              return (
                                <div
                                  key={optIdx}
                                  className={`px-3 py-2 rounded-xl border text-xs ${
                                    isCorrect
                                      ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold"
                                      : "bg-[#FAF9F6] border-[#E6E2DA] text-[#44403C]"
                                  }`}
                                >
                                  <span className="font-mono font-bold mr-1.5">
                                    {String.fromCharCode(65 + optIdx)}.
                                  </span>
                                  {opt}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {showMarkingScheme && (
                          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#D95D39]/25 space-y-1.5 text-xs text-[#44403C]">
                            {q.modelAnswer && (
                              <p>
                                <strong className="text-[#1C1917]">Model Answer: </strong>
                                {q.modelAnswer}
                              </p>
                            )}
                            {q.gradingRubric && (
                              <p>
                                <strong className="text-[#1C1917]">Grading Rubric: </strong>
                                {q.gradingRubric}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => onJumpToPage?.(q.page, q.documentId)}
                              className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold cursor-pointer"
                            >
                              [{q.documentName} • Page {q.page}]
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-6">
                    {(result.executiveAbstract || result.summary) && (
                      <div className="space-y-2 pb-5 border-b border-[#E6E2DA]">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D95D39]">
                          Executive Abstract
                        </span>
                        <p className="text-sm leading-relaxed text-[#44403C]">
                          {result.executiveAbstract || result.summary}
                        </p>
                      </div>
                    )}

                    {result.thematicFindings.length > 0 && (
                      <div className="space-y-3 pb-5 border-b border-[#E6E2DA]">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                          Thematic Findings
                        </span>
                        {result.thematicFindings.map((f, idx) => (
                          <div
                            key={f.id}
                            className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-[#1C1917]">
                                {idx + 1}. {f.theme}
                              </span>
                              <button
                                type="button"
                                onClick={() => onJumpToPage?.(f.page, f.documentId)}
                                className="px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold shrink-0 cursor-pointer"
                              >
                                [{f.documentName} • Page {f.page}]
                              </button>
                            </div>
                            {f.synthesis && (
                              <p className="text-xs text-[#44403C] leading-relaxed">
                                {f.synthesis}
                              </p>
                            )}
                            {f.quoteSnippet && (
                              <p className="text-[11px] text-[#57534E] border-l-2 border-[#D95D39]/40 pl-2.5 italic">
                                “{f.quoteSnippet}”
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {result.methodologyComparison.length > 0 && (
                      <div className="space-y-3 pb-5 border-b border-[#E6E2DA]">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                          Methodology Comparison
                        </span>
                        <div className="space-y-2">
                          {result.methodologyComparison.map((m, idx) => (
                            <div
                              key={m.id}
                              className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-bold text-[#1C1917]">
                                  {idx + 1}. {m.aspect}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => onJumpToPage?.(m.page, m.documentId)}
                                  className="px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold shrink-0 cursor-pointer"
                                >
                                  [{m.documentName} • Page {m.page}]
                                </button>
                              </div>
                              {m.detail && (
                                <p className="text-[#44403C] leading-relaxed">{m.detail}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {result.items.length > 0 && (
                      <div className="space-y-3">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D95D39]">
                          Claims &amp; Limitations Matrix
                        </span>
                        {result.items.map((it) => (
                          <div
                            key={it.id}
                            className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-[#1C1917]">
                                {it.category ? `[${it.category}] ` : ""}
                                {it.claim || it.front}
                              </span>
                              <button
                                type="button"
                                onClick={() => onJumpToPage?.(it.page, it.documentId)}
                                className="px-2 py-0.5 rounded-full bg-[#D95D39]/10 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold shrink-0 cursor-pointer"
                              >
                                [{it.documentName} • Page {it.page}]
                              </button>
                            </div>
                            {(it.evidenceQuote || it.back) && (
                              <p className="text-xs text-[#44403C] leading-relaxed">
                                {it.evidenceQuote || it.back}
                              </p>
                            )}
                            {it.futureDirection && (
                              <p className="text-[11px] text-[#57534E] pt-1">
                                <strong className="text-[#1C1917]">Future Direction: </strong>
                                {it.futureDirection}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
