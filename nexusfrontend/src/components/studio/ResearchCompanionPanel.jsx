"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Sparkles,
  GraduationCap,
  BookOpen,
  Microscope,
  Layers,
  RefreshCw,
  X,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  AlertCircle,
  MessageSquare,
  Award,
  FlaskConical,
} from "lucide-react";
import { documentsApi } from "@/services/documentsApi";

const companionCache = new Map();

const ROLE_LENSES = [
  { id: "demo", label: "All Tools (Demo)", icon: Layers },
  { id: "student", label: "Student", icon: GraduationCap },
  { id: "teacher", label: "Teacher", icon: BookOpen },
  { id: "researcher", label: "Researcher", icon: Microscope },
];

function resolveInitialRole(user) {
  if (user?.email?.toLowerCase() === "demo@gmail.com") return "demo";
  const raw = String(user?.ragPreferences?.domainRole || "").trim().toLowerCase();
  if (raw.includes("student")) return "student";
  if (raw.includes("teacher") || raw.includes("educator") || raw.includes("professor")) {
    return "teacher";
  }
  if (raw.includes("research")) return "researcher";
  return "demo";
}

function getTabsForRole(role) {
  switch (role) {
    case "student":
      return [
        { id: "brief", label: "Concept Brief" },
        { id: "flashcards", label: "Flashcards" },
        { id: "quiz", label: "Practice Quiz" },
      ];
    case "teacher":
      return [
        { id: "brief", label: "Pedagogical Brief" },
        { id: "exam", label: "Exam & Rubric Bank" },
        { id: "quiz", label: "Practice Quiz" },
      ];
    case "researcher":
      return [
        { id: "brief", label: "Methodology & Claims" },
        { id: "critique", label: "Critical Analysis" },
        { id: "flashcards", label: "Evidence Cards" },
      ];
    case "demo":
    default:
      return [
        { id: "brief", label: "Smart Brief" },
        { id: "flashcards", label: "Flashcards" },
        { id: "quiz", label: "Practice Quiz" },
        { id: "studio", label: "Exam / Critique" },
      ];
  }
}

function PagePill({ page, onJump }) {
  const pageNum = Number(page) || 1;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onJump?.(pageNum);
      }}
      className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#D95D39]/10 hover:bg-[#D95D39]/20 text-[#D95D39] border border-[#D95D39]/25 font-mono text-[10px] font-semibold transition-colors cursor-pointer shrink-0"
      title={`Jump to Page ${pageNum}`}
    >
      [Page {pageNum}]
    </button>
  );
}

function CompanionSkeleton() {
  return (
    <div className="p-4 space-y-3 animate-pulse">
      <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-4 space-y-2.5">
        <div className="h-3.5 bg-[#EBE6DC] rounded-md w-1/3" />
        <div className="h-3 bg-[#F5F2EB] rounded-md w-full" />
        <div className="h-3 bg-[#F5F2EB] rounded-md w-11/12" />
        <div className="h-3 bg-[#F5F2EB] rounded-md w-4/5" />
      </div>
      <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-4 space-y-2">
        <div className="h-3 bg-[#EBE6DC] rounded-md w-1/4" />
        <div className="h-10 bg-[#F5F2EB] rounded-xl w-full" />
        <div className="h-10 bg-[#F5F2EB] rounded-xl w-full" />
      </div>
    </div>
  );
}

function normalizeCompanionPayload(raw) {
  const payload = raw?.companion || raw?.data || raw || {};
  const briefObj = payload.brief || {};

  const summary =
    briefObj.summary ||
    payload.summary ||
    payload.overview ||
    "";

  const rawTakeaways =
    briefObj.keyTakeaways ||
    briefObj.takeaways ||
    payload.keyTakeaways ||
    payload.takeaways ||
    [];
  const takeaways = Array.isArray(rawTakeaways)
    ? rawTakeaways.map((t, idx) =>
        typeof t === "string"
          ? { id: `tk_${idx}`, text: t, page: 1 }
          : {
              id: t.id || `tk_${idx}`,
              text: t.text || t.point || t.title || t.summary || "",
              page: Number(t.page ?? t.pageNumber ?? t.pageStart ?? 1) || 1,
            }
      )
    : [];

  const rawSuggested =
    briefObj.suggestedQuestions ||
    payload.suggestedQuestions ||
    payload.questions ||
    [];
  const suggestedQuestions = Array.isArray(rawSuggested)
    ? rawSuggested.map((q, idx) =>
        typeof q === "string"
          ? { id: `sq_${idx}`, question: q, page: null, pageRange: null }
          : {
              id: q.id || `sq_${idx}`,
              question: q.question || q.query || q.text || "",
              page: Number(q.page ?? q.pageNumber ?? q.pageStart ?? 0) || null,
              pageRange:
                q.pageRange ||
                (q.pageStart
                  ? { start: Number(q.pageStart), end: Number(q.pageEnd || q.pageStart) }
                  : null),
            }
      )
    : [];

  const rawFlashcards = payload.flashcards || payload.evidenceCards || [];
  const flashcards = Array.isArray(rawFlashcards)
    ? rawFlashcards.map((fc, idx) => ({
        id: fc.id || `fc_${idx}`,
        front: fc.front || fc.question || fc.term || fc.claim || "",
        back: fc.back || fc.answer || fc.definition || fc.evidence || "",
        page: Number(fc.page ?? fc.pageNumber ?? fc.pageStart ?? 1) || 1,
      }))
    : [];

  const rawQuiz = payload.quiz || payload.practiceQuiz || [];
  const quiz = Array.isArray(rawQuiz)
    ? rawQuiz.map((q, idx) => ({
        id: q.id || `qz_${idx}`,
        question: q.question || q.prompt || "",
        options: Array.isArray(q.options) ? q.options : [],
        correctIndex:
          typeof q.correctIndex === "number"
            ? q.correctIndex
            : typeof q.answerIndex === "number"
            ? q.answerIndex
            : 0,
        explanation: q.explanation || q.rationale || "",
        page: Number(q.page ?? q.pageNumber ?? q.pageStart ?? 1) || 1,
      }))
    : [];

  const rawExam = payload.examBank || payload.examQuestions || payload.rubricBank || [];
  const examBank = Array.isArray(rawExam)
    ? rawExam.map((ex, idx) => ({
        id: ex.id || `ex_${idx}`,
        question: ex.question || ex.prompt || "",
        difficulty: ex.difficulty || ex.bloomLevel || "Medium",
        marks: ex.marks || ex.points || null,
        answerKey: ex.answerKey || ex.modelAnswer || ex.answer || "",
        rubric: ex.rubric || ex.gradingRubric || "",
        page: Number(ex.page ?? ex.pageNumber ?? ex.pageStart ?? 1) || 1,
      }))
    : [];

  const rawCritique = payload.critique || payload.criticalAnalysis || {};
  const limitations = Array.isArray(rawCritique.limitations || payload.limitations)
    ? (rawCritique.limitations || payload.limitations).map((item, idx) =>
        typeof item === "string"
          ? { id: `lim_${idx}`, title: "Limitation", detail: item, page: 1 }
          : {
              id: item.id || `lim_${idx}`,
              title: item.title || "Limitation",
              detail: item.detail || item.description || item.text || "",
              page: Number(item.page ?? item.pageNumber ?? item.pageStart ?? 1) || 1,
            }
      )
    : [];
  const researchGaps = Array.isArray(rawCritique.researchGaps || payload.researchGaps)
    ? (rawCritique.researchGaps || payload.researchGaps).map((item, idx) =>
        typeof item === "string"
          ? { id: `gap_${idx}`, title: "Research Gap", detail: item, page: 1 }
          : {
              id: item.id || `gap_${idx}`,
              title: item.title || "Research Gap",
              detail: item.detail || item.description || item.text || "",
              page: Number(item.page ?? item.pageNumber ?? item.pageStart ?? 1) || 1,
            }
      )
    : [];

  return {
    summary,
    takeaways,
    suggestedQuestions,
    flashcards,
    quiz,
    examBank,
    limitations,
    researchGaps,
  };
}

export default function ResearchCompanionPanel({
  documentId,
  documentMeta,
  user,
  onJumpToPage,
  onAskAi,
  onClose,
}) {
  const [activeRole, setActiveRole] = useState(() => resolveInitialRole(user));
  const [activeTab, setActiveTab] = useState("brief");
  const [rawCompanion, setRawCompanion] = useState(() => {
    const initialRole = resolveInitialRole(user);
    return documentId ? companionCache.get(`${documentId}:${initialRole}`) || null : null;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Interactive studio state
  const [cardIndex, setCardIndex] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [openRubrics, setOpenRubrics] = useState({});

  const tabs = useMemo(() => getTabsForRole(activeRole), [activeRole]);

  const loadCompanion = useCallback(
    async (roleToLoad, forceRefresh = false) => {
      if (!documentId) return;
      const cacheKey = `${documentId}:${roleToLoad}`;

      if (!forceRefresh && companionCache.has(cacheKey)) {
        setRawCompanion(companionCache.get(cacheKey));
        setError("");
        return;
      }

      setLoading(true);
      setError("");
      try {
        const res = await documentsApi.fetchDocumentCompanion(
          documentId,
          {},
          { role: roleToLoad, refresh: forceRefresh }
        );
        companionCache.set(cacheKey, res);
        setRawCompanion(res);
      } catch (err) {
        setError(err?.message || "Failed to generate companion insights.");
      } finally {
        setLoading(false);
      }
    },
    [documentId]
  );

  useEffect(() => {
    if (!documentId) return;
    const cacheKey = `${documentId}:${activeRole}`;
    if (companionCache.has(cacheKey)) return;

    let active = true;
    documentsApi
      .fetchDocumentCompanion(documentId, {}, { role: activeRole })
      .then((res) => {
        if (!active) return;
        companionCache.set(cacheKey, res);
        setRawCompanion(res);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Failed to generate companion insights.");
      });

    return () => {
      active = false;
    };
  }, [documentId, activeRole]);

  const handleRoleSwitch = (nextRole) => {
    setActiveRole(nextRole);
    const nextTabs = getTabsForRole(nextRole);
    if (!nextTabs.some((t) => t.id === activeTab)) {
      setActiveTab(nextTabs[0].id);
    }
    setCardIndex(0);
    setIsCardFlipped(false);
    const cacheKey = `${documentId}:${nextRole}`;
    if (companionCache.has(cacheKey)) {
      setRawCompanion(companionCache.get(cacheKey));
      setError("");
    }
  };

  const data = useMemo(
    () => normalizeCompanionPayload(rawCompanion),
    [rawCompanion]
  );

  const quizScore = useMemo(() => {
    let correct = 0;
    let answered = 0;
    data.quiz.forEach((q) => {
      if (quizAnswers[q.id] !== undefined) {
        answered += 1;
        if (quizAnswers[q.id] === q.correctIndex) correct += 1;
      }
    });
    return { correct, answered, total: data.quiz.length };
  }, [data.quiz, quizAnswers]);

  const currentCard = data.flashcards[cardIndex] || null;

  return (
    <div className="flex flex-col h-full min-h-[620px] w-full overflow-hidden bg-[#FAF9F6] text-[#1C1917] select-none">
      {/* Frosted Alabaster Header & Role Lens Switcher */}
      <div className="px-4 py-3 border-b border-[#E6E2DA] bg-[#FAF9F6]/90 backdrop-blur-md space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-[#D95D39]/10 border border-[#D95D39]/25 flex items-center justify-center text-[#D95D39] shrink-0">
              <Sparkles size={14} />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-[#1C1917] truncate">
                AI Research Companion
              </h3>
              <p className="font-mono text-[10px] text-[#8C857B] truncate">
                {documentMeta?.name || "Active Document"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => loadCompanion(activeRole, true)}
              disabled={loading}
              title="Refresh companion insights"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-medium text-[#1C1917] transition-colors cursor-pointer disabled:opacity-45"
            >
              <RefreshCw
                size={12}
                className={`text-[#D95D39] ${loading ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Companion"
                className="p-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Role Lens Switcher Pill Bar */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {ROLE_LENSES.map((lens) => {
            const Icon = lens.icon;
            const isActive = activeRole === lens.id;
            return (
              <button
                key={lens.id}
                type="button"
                onClick={() => handleRoleSwitch(lens.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#D95D39] text-white border-[#D95D39] shadow-2xs"
                    : "bg-white hover:bg-[#F5F2EB] text-[#57534E] border-[#E6E2DA]"
                }`}
              >
                <Icon size={11} />
                <span>{lens.label}</span>
              </button>
            );
          })}
        </div>

        {/* Studio Section Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F5F2EB] border border-[#E6E2DA] overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-fit px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-[#FFFFFF] text-[#D95D39] border border-[#E6E2DA] shadow-2xs"
                    : "text-[#57534E] hover:text-[#1C1917] border border-transparent"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div
        className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-4"
        data-lenis-prevent
      >
        {loading && !rawCompanion ? (
          <CompanionSkeleton />
        ) : error && !rawCompanion ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center p-6 max-w-sm mx-auto">
            <div className="w-10 h-10 rounded-xl bg-[#D95D39]/10 border border-[#D95D39]/25 flex items-center justify-center text-[#D95D39]">
              <AlertCircle size={18} />
            </div>
            <p className="text-xs font-semibold text-[#1C1917]">{error}</p>
            <button
              type="button"
              onClick={() => loadCompanion(activeRole, true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-xs font-semibold cursor-pointer"
            >
              Retry Generation
            </button>
          </div>
        ) : (
          <>
            {/* 1. SMART / ROLE BRIEF */}
            {activeTab === "brief" && (
              <div className="space-y-4">
                {data.summary && (
                  <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-4 space-y-2 shadow-2xs">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D95D39]">
                      Executive Brief
                    </span>
                    <p className="text-xs leading-relaxed text-[#44403C] select-text">
                      {data.summary}
                    </p>
                  </div>
                )}

                {data.takeaways.length > 0 && (
                  <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-4 space-y-2.5 shadow-2xs">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                      Grounded Key Takeaways
                    </span>
                    <div className="space-y-2">
                      {data.takeaways.map((tk) => (
                        <div
                          key={tk.id}
                          className="flex items-start justify-between gap-2.5 p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA]"
                        >
                          <p className="text-xs leading-relaxed text-[#1C1917] select-text">
                            {tk.text}
                          </p>
                          <PagePill page={tk.page} onJump={onJumpToPage} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {data.suggestedQuestions.length > 0 && (
                  <div className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-4 space-y-2.5 shadow-2xs">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                      Explore in RAG Chat
                    </span>
                    <div className="space-y-1.5">
                      {data.suggestedQuestions.map((sq) => (
                        <button
                          key={sq.id}
                          type="button"
                          onClick={() =>
                            onAskAi?.(sq.question, {
                              pageRange: sq.pageRange,
                            })
                          }
                          className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF9F6] hover:bg-[#F5F2EB] border border-[#E6E2DA] hover:border-[#D95D39]/50 transition-all cursor-pointer group"
                        >
                          <span className="flex items-center gap-2 min-w-0 text-xs font-medium text-[#1C1917] group-hover:text-[#D95D39]">
                            <MessageSquare size={12} className="text-[#D95D39] shrink-0" />
                            <span className="truncate">{sq.question}</span>
                          </span>
                          {sq.page && (
                            <span className="font-mono text-[10px] text-[#8C857B] shrink-0">
                              p. {sq.page}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. ACTIVE-RECALL / EVIDENCE FLASHCARDS */}
            {activeTab === "flashcards" && (
              <div className="space-y-3">
                {!currentCard ? (
                  <p className="text-xs text-[#8C857B] text-center py-8">
                    No flashcards generated for this document yet.
                  </p>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs text-[#57534E]">
                      <span className="font-mono text-[11px] font-semibold">
                        Card {cardIndex + 1} of {data.flashcards.length}
                      </span>
                      <PagePill page={currentCard.page} onJump={onJumpToPage} />
                    </div>

                    <div
                      onClick={() => setIsCardFlipped((prev) => !prev)}
                      className="min-h-[210px] bg-[#FFFFFF] border border-[#E6E2DA] hover:border-[#D95D39]/55 rounded-2xl p-5 flex flex-col justify-between shadow-xs cursor-pointer transition-all"
                    >
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#D95D39] font-semibold">
                        {isCardFlipped ? "Answer / Evidence" : "Prompt / Concept"}
                      </span>
                      <p className="text-sm font-semibold text-[#1C1917] leading-relaxed my-4 select-text">
                        {isCardFlipped ? currentCard.back : currentCard.front}
                      </p>
                      <span className="text-[11px] text-[#8C857B]">
                        Click card to {isCardFlipped ? "view prompt" : "reveal answer"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={cardIndex === 0}
                        onClick={() => {
                          setCardIndex((i) => Math.max(0, i - 1));
                          setIsCardFlipped(false);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-xs font-semibold text-[#1C1917] disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft size={13} />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCardFlipped((prev) => !prev)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-xs font-semibold cursor-pointer"
                      >
                        {isCardFlipped ? "Show Prompt" : "Reveal Answer"}
                      </button>
                      <button
                        type="button"
                        disabled={cardIndex >= data.flashcards.length - 1}
                        onClick={() => {
                          setCardIndex((i) =>
                            Math.min(data.flashcards.length - 1, i + 1)
                          );
                          setIsCardFlipped(false);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-xs font-semibold text-[#1C1917] disabled:opacity-40 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 3. SELF-GRADING PRACTICE QUIZ */}
            {activeTab === "quiz" && (
              <div className="space-y-3">
                {data.quiz.length > 0 && (
                  <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#FFFFFF] border border-[#E6E2DA]">
                    <span className="text-xs font-semibold text-[#1C1917]">
                      Self-Check Score
                    </span>
                    <span className="font-mono text-xs font-bold text-[#D95D39]">
                      {quizScore.correct} / {quizScore.total} Correct
                    </span>
                  </div>
                )}

                {data.quiz.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  const isAnswered = chosen !== undefined;
                  return (
                    <div
                      key={q.id}
                      className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-4 space-y-2.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#1C1917] leading-snug">
                          {qIdx + 1}. {q.question}
                        </p>
                        <PagePill page={q.page} onJump={onJumpToPage} />
                      </div>

                      <div className="space-y-1.5">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          const isCorrect = optIdx === q.correctIndex;
                          let style =
                            "bg-[#FAF9F6] hover:bg-[#F5F2EB] border-[#E6E2DA] text-[#1C1917]";
                          if (isAnswered) {
                            if (isCorrect) {
                              style =
                                "bg-emerald-50 border-emerald-300 text-emerald-900";
                            } else if (isSelected) {
                              style = "bg-rose-50 border-rose-300 text-rose-900";
                            }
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
                              className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors cursor-pointer ${style}`}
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
                        <p className="text-[11px] leading-relaxed text-[#44403C] bg-[#FAF9F6] border border-[#E6E2DA] rounded-xl p-2.5">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* 4. TEACHER EXAM BANK & RESEARCHER CRITIQUE */}
            {(activeTab === "exam" ||
              activeTab === "critique" ||
              activeTab === "studio") && (
              <div className="space-y-4">
                {(activeTab === "exam" || activeTab === "studio") &&
                  data.examBank.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#1C1917]">
                        <Award size={14} className="text-[#D95D39]" />
                        <span>Exam &amp; Rubric Bank</span>
                      </div>
                      {data.examBank.map((ex, idx) => {
                        const isOpen = Boolean(openRubrics[ex.id]);
                        return (
                          <div
                            key={ex.id}
                            className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-4 space-y-2.5 shadow-2xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-[#1C1917] leading-snug">
                                Q{idx + 1}. {ex.question}
                              </p>
                              <PagePill page={ex.page} onJump={onJumpToPage} />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E2DA] font-mono text-[10px] text-[#57534E]">
                                {ex.difficulty}
                                {ex.marks ? ` • ${ex.marks} pts` : ""}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenRubrics((prev) => ({
                                    ...prev,
                                    [ex.id]: !prev[ex.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D95D39] hover:underline cursor-pointer"
                              >
                                {isOpen ? <EyeOff size={12} /> : <Eye size={12} />}
                                <span>
                                  {isOpen
                                    ? "Hide Key & Rubric"
                                    : "Show Answer Key & Rubric"}
                                </span>
                              </button>
                            </div>
                            {isOpen && (
                              <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-2 text-xs text-[#44403C]">
                                {ex.answerKey && (
                                  <p>
                                    <strong className="text-[#1C1917]">
                                      Answer Key:{" "}
                                    </strong>
                                    {ex.answerKey}
                                  </p>
                                )}
                                {ex.rubric && (
                                  <p>
                                    <strong className="text-[#1C1917]">
                                      Rubric:{" "}
                                    </strong>
                                    {ex.rubric}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                {(activeTab === "critique" || activeTab === "studio") &&
                  (data.limitations.length > 0 || data.researchGaps.length > 0) && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#1C1917]">
                        <FlaskConical size={14} className="text-[#D95D39]" />
                        <span>Critical Analysis: Limitations &amp; Gaps</span>
                      </div>
                      {[...data.limitations, ...data.researchGaps].map((item) => (
                        <div
                          key={item.id}
                          className="bg-[#FFFFFF] border border-[#E6E2DA] rounded-2xl p-4 space-y-2 shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-[#1C1917]">
                              {item.title}
                            </span>
                            <PagePill page={item.page} onJump={onJumpToPage} />
                          </div>
                          <p className="text-xs leading-relaxed text-[#44403C]">
                            {item.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
