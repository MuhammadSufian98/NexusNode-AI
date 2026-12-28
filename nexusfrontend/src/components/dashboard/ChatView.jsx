"use client";

import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import {
  ArrowUp,
  Folder,
  FileText,
  Upload,
  ChevronLeft,
  ChevronDown,
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Trash2,
  MessageSquare,
  Copy,
  Check,
  Edit3,
  StopCircle,
  Hash,
  Compass,
  PanelLeftOpen,
  PanelLeftClose,
  Plus,
  ArrowLeftRight,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Volume2,
  Square,
  Layers,
  Globe,
  ExternalLink,
  Network,
  ShieldCheck,
  Lock,
  KeyRound,
  Clock,
} from "lucide-react";
import toast from "react-hot-toast";
import { useChatStore, useDocumentStore, useUiStore, useAuth, useSettingsStore } from "@/store";
import { formatCountdownToReset } from "@/lib/byokProviders";
import { extractRawText } from "@/utils/textSanitizers";
import {
  normalizeMathGlyphs,
  copyRichMessage,
} from "@/utils/chatUtils";
import { useTypewriterStream } from "@/hooks/useTypewriterStream";
import { useSpeechController } from "@/hooks/useSpeechReader";
import ChatExportMenu from "@/components/dashboard/ChatExportMenu";
import DocumentScopePopover from "@/components/dashboard/DocumentScopePopover";
import { prefetchPdf } from "@/lib/pdfCache";
import dynamic from "next/dynamic";

const InlinePdfPreviewPane = dynamic(
  () => import("@/components/dashboard/InlinePdfPreviewPane"),
  { ssr: false }
);

const DocumentKnowledgeTree = dynamic(
  () => import("@/components/tree/DocumentKnowledgeTree"),
  { ssr: false }
);

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";
import "katex/dist/katex.min.css";

// -------------------------------------------------------------
// SKELETON LOADERS
// -------------------------------------------------------------
function ChatSessionSkeleton() {
  return (
    <div className="space-y-6 max-w-3xl mx-auto w-full py-6 px-2">
      <div className="flex gap-3 items-start animate-pulse">
        <div className="w-8 h-8 rounded-xl bg-surface-elevated border border-border-subtle shrink-0 mt-0.5" />
        <div className="space-y-2 flex-1 max-w-[80%]">
          <div className="h-2.5 bg-surface-elevated rounded-full w-24" />
          <div className="p-4 bg-surface border border-border-subtle rounded-2xl rounded-tl-sm space-y-2.5">
            <div className="h-3 bg-surface-elevated rounded-md w-full" />
            <div className="h-3 bg-surface-elevated rounded-md w-11/12" />
            <div className="h-3 bg-surface-elevated rounded-md w-3/4" />
          </div>
        </div>
      </div>

      <div className="flex gap-3 items-start justify-end animate-pulse">
        <div className="space-y-2 flex-1 max-w-[65%] flex flex-col items-end">
          <div className="h-2.5 bg-surface-elevated rounded-full w-16" />
          <div className="p-3.5 bg-surface-elevated border border-border-subtle rounded-2xl rounded-tr-sm space-y-2 w-full">
            <div className="h-3 bg-surface rounded-md w-full" />
            <div className="h-3 bg-surface rounded-md w-2/3 ml-auto" />
          </div>
        </div>
      </div>
    </div>
  );
}

function SessionListSkeleton() {
  return (
    <div className="space-y-1.5 animate-pulse p-1">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="p-3 bg-surface border border-border-subtle rounded-xl space-y-1.5"
        >
          <div className="h-3 bg-surface-elevated rounded-md w-3/4" />
          <div className="h-2 bg-surface-elevated rounded-md w-1/2" />
        </div>
      ))}
    </div>
  );
}

// -------------------------------------------------------------
// CODE HIGHLIGHTING BLOCK
// -------------------------------------------------------------
const CustomCodeBlock = ({ className, children, ...props }) => {
  const match = /language-(\w+)/.exec(className || "");
  const isBlock = match || String(children).includes("\n");
  const [copied, setCopied] = useState(false);
  const rawCode = extractRawText(children).replace(/\n$/, "");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy code: ", err);
    }
  };

  if (!isBlock) {
    return (
      <code
        className="px-1.5 py-0.5 rounded-md bg-accent-soft text-accent font-mono text-[11px] font-semibold border border-accent/20"
        {...props}
      >
        {children}
      </code>
    );
  }

  return (
    <div className="relative group/code rounded-xl overflow-hidden my-3 border border-slate-800 bg-[#0A0D14] w-full">
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#10141E] border-b border-slate-800 text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-400 select-none">
        <span className="flex items-center gap-1.5 text-slate-300">
          <Hash size={11} className="text-accent" />
          {match ? match[1] : "terminal"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check size={12} className="text-emerald-400" />
              <span className="text-emerald-400 font-sans">Copied</span>
            </>
          ) : (
            <>
              <Copy size={12} />
              <span className="font-sans">Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[11px] sm:text-xs font-mono text-slate-100 leading-relaxed no-scrollbar">
        <code className={className} {...props}>
          {children}
        </code>
      </pre>
    </div>
  );
};

function getHostname(url) {
  if (!url || typeof url !== "string") return "External source";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// -------------------------------------------------------------
// DELIMITER NORMALIZER (LaTeX & Citation Pills)
// -------------------------------------------------------------
function normalizeLatexDelimiters(markdown) {
  if (!markdown || typeof markdown !== "string") return "";

  let processed = markdown;

  // 1. Convert block math \[ ... \] -> $$ ... $$
  processed = processed.replace(/\\\[([\s\S]*?)\\\]/g, (match, formula) => `$$\n${formula.trim()}\n$$`);

  // 2. Convert inline math \( ... \) -> $ ... $
  processed = processed.replace(/\\\(([\s\S]*?)\\\)/g, (match, formula) => `$${formula.trim()}$`);

  // 3. Strip any dangling unclosed \( or \[ (e.g. truncated streaming/final text)
  processed = processed.replace(/\\\[(?![\s\S]*?\\\])/g, "");
  processed = processed.replace(/\\\((?![\s\S]*?\\\))/g, "");

  // 4. Wrap bare \begin{bmatrix}...\end{bmatrix} or \begin{pmatrix}...\end{pmatrix} in $$...$$ if not already delimited
  processed = processed.replace(
    /(?<!\$\$[\s\S]{0,10})\\begin\{(bmatrix|pmatrix)\}([\s\S]*?)\\end\{\1\}(?![\s\S]{0,10}\$\$)/g,
    (match) => `$$\n${match.trim()}\n$$`
  );

  return processed;
}

function normalizeMessageContent(text, allowCitations = true) {
  if (!text || typeof text !== "string") return "";

  // 0. Normalize Unicode mathematical glyphs & repair legacy kerning artifacts
  let processed = normalizeMathGlyphs(text);

  // 1. Normalize LaTeX delimiters and guard unclosed math
  processed = normalizeLatexDelimiters(processed);

  // 4. Normalize all [N](#citation-N) and 【N】 links into clean [N] tokens BEFORE rendering
  //    so ReactMarkdown never greedily spans text-accent across surrounding prose.
  processed = processed.replace(/\[(\d+)\]\(#citation-\d+\)/g, "[$1]");
  processed = processed.replace(/【(\d+)】/g, "[$1]");

  if (!allowCitations) {
    // Hold back inline citation pills while typewriter rendering is still in progress
    processed = processed.replace(/(?<!\[|!|#)\[(?:Web\s+)?(\d+)\](?!\(|\:)/gi, "");
  }

  return processed;
}

/**
 * Non-greedy per-token citation pill renderer.
 * Splits text nodes by /(\[\d+\])/g so ONLY compact [N] badges get text-accent styling.
 */
function renderWithCitations(children, msg, onSelectCitationBadge, allowCitations) {
  if (!allowCitations || children === null || children === undefined) {
    return children;
  }

  if (typeof children === "string") {
    const parts = children.split(/(\[(?:Web\s+)?\d+\])/gi);
    if (parts.length === 1) return children;
    return parts.map((part, idx) => {
      const webMatch = /^\[Web\s+(\d+)\]$/i.exec(part);
      if (webMatch) {
        const webNum = parseInt(webMatch[1], 10);
        const webTarget =
          msg?.webCitations?.find((c) => Number(c.index) === webNum) ||
          msg?.webCitations?.[webNum - 1];
        const webLabel = webTarget
          ? `${webTarget.title || "Web Source"} (${getHostname(webTarget.url)})`
          : `Web source [${webNum}]`;

        if (webTarget?.url) {
          return (
            <a
              key={`web-cit-${webNum}-${idx}`}
              href={webTarget.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 text-[11px] font-mono font-semibold rounded-md bg-accent-soft text-accent border border-accent/20 hover:border-accent/40 transition-colors cursor-pointer align-baseline select-none no-underline"
              title={webLabel}
            >
              <span>[Web {webNum}]</span>
            </a>
          );
        }

        return (
          <span
            key={`web-cit-${webNum}-${idx}`}
            className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 text-[11px] font-mono font-semibold rounded-md bg-accent-soft text-accent border border-accent/20 align-baseline select-none"
            title={webLabel}
          >
            [Web {webNum}]
          </span>
        );
      }

      const match = /^\[(\d+)\]$/.exec(part);
      if (!match) return part;
      const citNum = parseInt(match[1], 10);
      const citTarget =
        msg?.citations?.[citNum - 1] ||
        msg?.citations?.find(
          (c) => c.citationNumber === citNum || c.index === citNum
        );
      const citLabel = citTarget
        ? `${citTarget.documentName || citTarget.fileName || "Document"} • p. ${citTarget.pageNumber || 1}`
        : `Inspect citation [${citNum}]`;
      return (
        <button
          key={`cit-${citNum}-${idx}`}
          type="button"
          data-tour-target={
            citTarget?.documentId === "__tutorial_research_paper__"
              ? "tutorial-citation"
              : undefined
          }
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSelectCitationBadge?.(citNum, msg);
          }}
          className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 text-[11px] font-mono font-semibold rounded-md bg-accent-soft text-accent border border-accent/20 hover:border-accent/40 transition-colors cursor-pointer align-baseline select-none"
          title={citLabel}
        >
          <span>[{citNum}]</span>
        </button>
      );
    });
  }

  if (Array.isArray(children)) {
    return children.map((child, idx) => {
      const rendered = renderWithCitations(child, msg, onSelectCitationBadge, allowCitations);
      if (React.isValidElement(rendered) && rendered.key == null) {
        return React.cloneElement(rendered, { key: `cit-node-${idx}` });
      }
      return rendered;
    });
  }

  if (React.isValidElement(children)) {
    const typeName = typeof children.type === "string" ? children.type : "";
    const className = String(children.props?.className || "");
    if (
      typeName === "code" ||
      typeName === "pre" ||
      typeName === "button" ||
      typeName === "a" ||
      className.includes("katex")
    ) {
      return children;
    }
    if (children.props?.children !== undefined) {
      return React.cloneElement(children, {
        ...children.props,
        children: renderWithCitations(
          children.props.children,
          msg,
          onSelectCitationBadge,
          allowCitations
        ),
      });
    }
  }

  return children;
}

// -------------------------------------------------------------
// VERBATIM CITATIONS ACCORDION & CHIPS
// -------------------------------------------------------------
const MAX_VISIBLE_PILLS = 4;

const CustomCitationsAccordion = ({ citations, onSelectCitation }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showAllPills, setShowAllPills] = useState(false);
  const excerptContainerRef = useRef(null);

  const groupedByPage = useMemo(() => {
    if (!citations || citations.length === 0) return [];
    const map = new Map();
    citations.forEach((cit) => {
      const pageKey = Number(cit.pageNumber) || 1;
      if (!map.has(pageKey)) {
        map.set(pageKey, {
          primaryCitation: cit,
          pageNumber: pageKey,
          documentName: cit.documentName || cit.fileName || "Doc",
          documentId: cit.documentId,
          count: 0,
          highestScore: cit.similarityScore || cit.score || 0,
          excerpts: [],
        });
      }
      const group = map.get(pageKey);
      group.count += 1;
      group.excerpts.push(cit);
      const score = cit.similarityScore || cit.score || 0;
      if (score > group.highestScore) {
        group.highestScore = score;
      }
    });

    return Array.from(map.values()).sort((a, b) => a.pageNumber - b.pageNumber);
  }, [citations]);

  if (!citations || citations.length === 0) return null;

  const visiblePills = showAllPills
    ? groupedByPage
    : groupedByPage.slice(0, MAX_VISIBLE_PILLS);
  const hiddenCount = groupedByPage.length - MAX_VISIBLE_PILLS;

  return (
    <div className="mt-3 pt-2.5 border-t border-border-subtle space-y-2.5">
      {/* 1. Deduplicated Clickable Citation Badges by Page */}
      <div className="flex flex-wrap items-center gap-1.5">
        {visiblePills.map((group) => {
          const matchPercent = group.highestScore
            ? Math.round(group.highestScore * 100)
            : null;

          return (
            <button
              key={`page-pill-${group.pageNumber}`}
              type="button"
              data-tour-target={
                group.primaryCitation?.documentId === "__tutorial_research_paper__"
                  ? "tutorial-citation-pill"
                  : undefined
              }
              onClick={() =>
                onSelectCitation &&
                onSelectCitation(group.primaryCitation, citations)
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium ios-glass-pill transition-all duration-150 active:scale-[0.98] cursor-pointer group/chip shadow-2xs select-none"
              title={`Page ${group.pageNumber} (${group.count} excerpt${group.count > 1 ? "s" : ""}) - ${group.documentName}`}
            >
              <FileText
                size={11}
                className="text-accent shrink-0 group-hover/chip:scale-110 transition-transform"
              />
              <span className="font-semibold text-text-primary group-hover/chip:text-accent truncate max-w-[120px] sm:max-w-[150px]">
                {group.documentName}
              </span>
              <span className="text-accent font-mono text-[10px] font-bold">
                • Page {group.pageNumber}
              </span>
              {group.count > 1 && (
                <span className="text-[9px] font-mono font-medium text-text-muted bg-surface border border-border-subtle px-1 py-0.2 rounded-full">
                  {group.count} excerpts
                </span>
              )}
              {matchPercent !== null && (
                <span className="text-[9px] font-mono font-semibold px-1 py-0.2 rounded bg-surface text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 ml-0.5">
                  {matchPercent}%
                </span>
              )}
            </button>
          );
        })}

        {!showAllPills && hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setShowAllPills(true)}
            className="inline-flex items-center px-2 py-1 rounded-full text-[10px] font-mono font-semibold text-text-secondary hover:text-text-primary bg-surface-elevated hover:bg-surface border border-border-subtle transition-all duration-150 cursor-pointer active:scale-[0.98] select-none"
            title="Show all cited pages"
          >
            +{hiddenCount} more
          </button>
        )}
      </div>

      {/* 2. Expandable Verbatim Text Excerpts Accordion */}
      <div>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-2 text-text-muted hover:text-accent font-semibold transition-colors duration-150 cursor-pointer py-0.5 text-[11px]"
        >
          <div className="w-4 h-4 rounded-md bg-surface-elevated border border-border-subtle flex items-center justify-center text-text-secondary shrink-0">
            <BookOpen size={10} />
          </div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-secondary">
            {citations.length} Ground-Truth Excerpt{citations.length > 1 ? "s" : ""}
          </span>
          <ChevronDown
            size={11}
            className={`text-text-muted transition-transform duration-200 ${
              isOpen ? "rotate-180 text-accent" : ""
            }`}
          />
        </button>

        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={excerptContainerRef}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="overflow-hidden space-y-2 mt-2"
            >
              {citations.map((c, i) => (
                <div
                  key={i}
                  onClick={() => onSelectCitation && onSelectCitation(c, citations)}
                  className="text-[11px] leading-relaxed border border-border-subtle bg-surface-elevated/70 hover:bg-surface hover:border-accent/50 p-2.5 rounded-xl transition-all duration-150 cursor-pointer group/cit active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-text-primary group-hover/cit:text-accent font-mono text-[10px] uppercase truncate transition-colors duration-150">
                      <span className="w-1.5 h-1.5 bg-accent rounded-full shrink-0" />
                      <span>{c.documentName || c.fileName || "Source Document"}</span>
                      {c.pageNumber && (
                        <span className="text-text-muted font-normal lowercase">
                          • pg {c.pageNumber}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {(c.similarityScore || c.score) && (
                        <span className="font-mono text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.2 rounded">
                          {Math.round((c.similarityScore || c.score) * 100)}% Match
                        </span>
                      )}
                      <span className="text-accent text-[9px] font-mono font-bold opacity-0 group-hover/cit:opacity-100 transition-opacity ml-1 flex items-center gap-0.5">
                        Inspect &rarr;
                      </span>
                    </div>
                  </div>
                  <p className="font-normal text-text-secondary italic">
                    &ldquo;
                    {normalizeMathGlyphs(
                      c.textSnippet ||
                        c.snippet ||
                        "Document passage extracted from source."
                    )}
                    &rdquo;
                  </p>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// MESSAGE BUBBLE COMPONENT (CLAUDE / CHATGPT EDITORIAL STYLE)
// -------------------------------------------------------------
const MessageBubble = React.memo(
  ({
    msg,
    user,
    documentName,
    editingMessageId,
    editingText,
    setEditingMessageId,
    setEditingText,
    editMessagePrompt,
    onSelectCitation,
    onSelectCitationBadge,
    onTypingComplete,
    onBranchToWebSearch,
    onOpenLinkedWebConversation,
    allowWebFallback = true,
    allowExport = true,
    isProcessing = false,
    isStreamingMessage = false,
    isSpeaking = false,
    activeWordIndex = -1,
    speechRenderNodes = EMPTY_ARRAY,
    onToggleSpeech,
    onAuditAnswer,
  }) => {
    const isUser = msg.role === "user";
    const [copied, setCopied] = useState(false);
    const [searchedFallback, setSearchedFallback] = useState(false);
    const isWebFallbackSearched =
      Boolean(msg.webFallbackTriggered) || (searchedFallback && isProcessing);
    const proseRef = useRef(null);
    const activeWordRef = useRef(null);

    const handleToggleSpeech = () => {
      onToggleSpeech?.(msg.id, msg.content);
    };

    useEffect(() => {
      if (!isSpeaking || activeWordIndex < 0) return;
      if (activeWordIndex === 0 || activeWordIndex % 8 === 0) {
        activeWordRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }
    }, [isSpeaking, activeWordIndex]);

    const isThinking =
      !isUser &&
      msg.status === "thinking" &&
      !(msg.content || "").trim();

    const shouldAnimate =
      !isUser &&
      (msg.status === "thinking" ||
        msg.status === "typing" ||
        Boolean(msg.isStreaming || isStreamingMessage));

    const { displayedText, isTypingComplete } = useTypewriterStream(
      msg.content,
      Boolean(msg.isStreaming || isStreamingMessage),
      shouldAnimate
    );

    const isDone =
      !isUser &&
      !isThinking &&
      (msg.status === "done" ||
        (isTypingComplete && !msg.isStreaming && !isStreamingMessage));

    useEffect(() => {
      if (
        !isUser &&
        !isThinking &&
        isTypingComplete &&
        !msg.isStreaming &&
        !isStreamingMessage &&
        msg.status !== "done"
      ) {
        onTypingComplete?.(msg.id);
      }
    }, [
      isUser,
      isThinking,
      isTypingComplete,
      msg.isStreaming,
      isStreamingMessage,
      msg.status,
      msg.id,
      onTypingComplete,
    ]);

    const normalizedContent = useMemo(() => {
      return normalizeMessageContent(displayedText, isDone);
    }, [displayedText, isDone]);

    const handleCopy = async () => {
      try {
        await copyRichMessage(msg.content, proseRef.current);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.error("Failed to copy message:", err);
      }
    };

    const userInitials = useMemo(() => {
      const name = user?.full_name || user?.name || user?.email || "U";
      const parts = String(name).trim().split(/\s+/);
      if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      }
      return String(name).slice(0, 2).toUpperCase();
    }, [user]);

    if (isUser) {
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-start justify-end gap-2.5 w-full"
        >
          <div className="flex flex-col items-end gap-1.5 max-w-[82%] sm:max-w-[74%]">
            {editingMessageId === msg.id ? (
              <div className="flex flex-col gap-2 w-full min-w-[260px]">
                <textarea
                  value={editingText}
                  onChange={(e) => setEditingText(e.target.value)}
                  className="w-full text-sm p-3 bg-surface border border-border-subtle focus:border-accent rounded-xl focus:outline-none font-medium text-text-primary resize-none"
                  rows={3}
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingMessageId(null)}
                    className="px-2.5 py-1 text-xs font-semibold text-text-muted hover:text-text-primary rounded-lg hover:bg-surface-elevated transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!editingText.trim()) return;
                      await editMessagePrompt(msg.id, editingText);
                      setEditingMessageId(null);
                    }}
                    className="px-3 py-1 text-xs font-semibold text-accent-fg bg-accent rounded-lg hover:opacity-95 transition-opacity cursor-pointer active:scale-[0.98]"
                  >
                    Update
                  </button>
                </div>
              </div>
            ) : (
              <div className="group/user-msg relative">
                <div className="bg-accent/12 text-text-primary rounded-2xl rounded-tr-xs px-4 py-2.5 text-[14.5px] leading-[1.65] border border-accent/25 select-text whitespace-pre-wrap font-normal">
                  {msg.content}
                </div>

                {/* Edit trigger on hover */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingMessageId(msg.id);
                    setEditingText(msg.content);
                  }}
                  className="opacity-100 sm:opacity-0 sm:group-hover/user-msg:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 absolute -left-7 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-primary rounded-md cursor-pointer"
                  title="Edit prompt"
                  aria-label="Edit prompt"
                >
                  <Edit3 size={13} />
                </button>
              </div>
            )}
          </div>

          {/* User Real Profile Avatar */}
          <div className="w-7 h-7 rounded-full bg-accent-soft text-accent border border-accent/30 flex items-center justify-center relative overflow-hidden shrink-0 mt-0.5 text-[10px] font-bold select-none">
            {user?.avatarUrl || user?.avatar ? (
              <Image
                src={user.avatarUrl || user.avatar}
                alt={user.name || "User"}
                fill
                sizes="28px"
                className="object-cover"
                unoptimized
              />
            ) : (
              <span>{userInitials}</span>
            )}
          </div>
        </motion.div>
      );
    }

    // Assistant Response: 3-Stage WhatsApp-style lifecycle
    if (isThinking) {
      return (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="flex gap-2.5 w-full text-text-primary items-center"
        >
          <div className="w-7 h-7 rounded-full bg-accent/12 border border-accent/30 flex items-center justify-center text-accent font-extrabold text-xs shrink-0 select-none">
            N
          </div>
          <div
            className="bg-surface border border-border-subtle rounded-2xl rounded-tl-xs px-4 py-3 shadow-2xs inline-flex items-center gap-1.5"
            aria-label="Thinking"
          >
            <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce [animation-delay:-0.3s]" />
            <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce [animation-delay:-0.15s]" />
            <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" />
          </div>
        </motion.div>
      );
    }

    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="flex gap-2.5 w-full text-text-primary group/assistant items-start"
      >
        {/* Minimal Editorial 'N' Monogram Avatar */}
        <div className="w-7 h-7 rounded-full bg-accent/12 border border-accent/30 flex items-center justify-center text-accent font-extrabold text-xs shrink-0 mt-0.5 select-none">
          N
        </div>

        <div className="flex-1 min-w-0 max-w-[92%] sm:max-w-[88%] space-y-2">
          <div className="bg-surface border border-border-subtle rounded-2xl rounded-tl-xs px-4 py-3 shadow-2xs space-y-3">
            {msg.sourceType === "web" && (
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border border-accent/25 bg-accent/10 text-accent select-none">
                  <Globe size={11} className="shrink-0" />
                  <span>Web Grounded • External Sources</span>
                </span>
              </div>
            )}
            {/* Prose Content (or Speech-Synced 3-Zone Progressive Highlighter while TTS plays) */}
            <div ref={proseRef} className="prose prose-sm max-w-none text-text-primary select-text">
            {isSpeaking && speechRenderNodes.length > 0 ? (
              <p className="text-[15px] leading-[1.8] font-normal text-text-primary whitespace-pre-wrap">
                {speechRenderNodes.map((node, idx) => {
                  if (node.type === "space") {
                    return <React.Fragment key={idx}>{node.text}</React.Fragment>;
                  }
                  const i = node.wordIndex;
                  const isActiveWord = i === activeWordIndex;
                  const isAlreadyRead = i < activeWordIndex;

                  return (
                    <span
                      key={idx}
                      ref={isActiveWord ? activeWordRef : undefined}
                      className={
                        isActiveWord
                          ? "opacity-100 bg-accent/20 text-text-primary rounded-[4px] px-1 -mx-0.5 transition-all duration-300 ease-in-out"
                          : isAlreadyRead
                          ? "opacity-100 text-text-primary transition-all duration-300 ease-in-out"
                          : "opacity-35 transition-all duration-300 ease-in-out"
                      }
                    >
                      {node.word}
                    </span>
                  );
                })}
              </p>
            ) : (
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={
                !isDone
                  ? [[rehypeKatex, { throwOnError: false, strict: false, errorColor: "inherit" }]]
                  : [[rehypeKatex, { throwOnError: false, strict: false, errorColor: "inherit" }], rehypeHighlight]
              }
              components={{
                code: CustomCodeBlock,
                a: ({ node, href, children, ...props }) => {
                  if (href && href.startsWith("#citation-")) {
                    const citNum = parseInt(href.replace("#citation-", ""), 10);
                    const citTarget =
                      msg.citations?.[citNum - 1] ||
                      msg.citations?.find(
                        (c) => c.citationNumber === citNum || c.index === citNum
                      );
                    const citLabel = citTarget
                      ? `${citTarget.documentName || citTarget.fileName || "Document"} • p. ${citTarget.pageNumber || 1}`
                      : `Inspect citation [${citNum}]`;
                    return (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onSelectCitationBadge &&
                            onSelectCitationBadge(citNum, msg);
                        }}
                        className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 text-[11px] font-mono font-semibold rounded-md bg-accent-soft text-accent border border-accent/20 hover:border-accent/40 transition-colors cursor-pointer align-baseline select-none"
                        title={citLabel}
                      >
                        <span>[{citNum}]</span>
                      </button>
                    );
                  }
                  return (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent underline hover:opacity-85 font-medium transition-opacity"
                      {...props}
                    >
                      {children}
                    </a>
                  );
                },
                h1: ({ node, children, ...props }) => (
                  <h1 className="text-xl font-bold tracking-tight text-text-primary mt-6 mb-2" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </h1>
                ),
                h2: ({ node, children, ...props }) => (
                  <h2 className="text-lg font-bold tracking-tight text-text-primary mt-5 mb-2" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </h2>
                ),
                h3: ({ node, children, ...props }) => (
                  <h3 className="text-base font-semibold tracking-tight text-text-primary mt-4 mb-1.5" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </h3>
                ),
                p: ({ node, children, ...props }) => (
                  <p
                    className="text-[15px] leading-[1.7] font-normal mb-3.5 last:mb-0 text-text-primary"
                    {...props}
                  >
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </p>
                ),
                ul: ({ node, ...props }) => (
                  <ul
                    className="list-disc pl-5 mb-3.5 space-y-1.5 text-[15px] leading-[1.7] text-text-primary"
                    {...props}
                  />
                ),
                ol: ({ node, ...props }) => (
                  <ol
                    className="list-decimal pl-5 mb-3.5 space-y-1.5 text-[15px] leading-[1.7] text-text-primary"
                    {...props}
                  />
                ),
                li: ({ node, children, ...props }) => (
                  <li className="leading-[1.7]" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </li>
                ),
                strong: ({ node, children, ...props }) => (
                  <strong className="font-semibold text-text-primary" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </strong>
                ),
                em: ({ node, children, ...props }) => (
                  <em className="italic" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </em>
                ),
                table: ({ node, ...props }) => (
                  <div className="overflow-x-auto rounded-lg border border-border-subtle my-3">
                    <table className="min-w-full text-xs text-text-primary divide-y divide-border-subtle" {...props} />
                  </div>
                ),
                th: ({ node, children, ...props }) => (
                  <th className="px-3 py-2 text-left font-semibold bg-surface-elevated text-text-primary" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </th>
                ),
                td: ({ node, children, ...props }) => (
                  <td className="px-3 py-2 border-t border-border-subtle text-text-secondary" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </td>
                ),
                blockquote: ({ node, children, ...props }) => (
                  <blockquote className="border-l-2 border-accent/50 pl-3.5 italic text-text-secondary my-3 text-[14px]" {...props}>
                    {renderWithCitations(children, msg, onSelectCitationBadge, isDone)}
                  </blockquote>
                ),
              }}
            >
              {normalizedContent}
            </ReactMarkdown>
            )}
          </div>

            {/* Citations Excerpts Accordion (Stage 3 only) */}
            {isDone && msg.citations && msg.citations.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                <CustomCitationsAccordion
                  citations={msg.citations}
                  onSelectCitation={onSelectCitation}
                />
              </motion.div>
            )}

            {/* Opt-In Web Fallback / Linked Web Research Banner (Stage 3 only) */}
            {isDone &&
              (msg.canWebFallback === true || msg.sourceType === "pdf_empty") &&
              (Boolean(msg.linkedWebConversationId) || allowWebFallback) && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-border-subtle/70"
              >
                <span className="text-xs text-text-muted">
                  Not found in your uploaded PDFs.
                </span>
                {msg.linkedWebConversationId ? (
                  <button
                    type="button"
                    onClick={() => onOpenLinkedWebConversation?.(msg.linkedWebConversationId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-accent/30 bg-accent/10 hover:bg-accent/15 text-accent px-3 py-1.5 text-xs font-medium transition-all cursor-pointer active:scale-[0.97]"
                  >
                    <Globe size={13} className="shrink-0" />
                    <span>View in Web Research</span>
                    <ArrowRight size={13} className="shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isWebFallbackSearched || isProcessing}
                    onClick={() => {
                      if (isWebFallbackSearched || isProcessing) return;
                      setSearchedFallback(true);
                      onBranchToWebSearch?.({
                        originMessageId: msg.id,
                        query: msg.fallbackQuery,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-accent/30 bg-accent/10 hover:bg-accent/15 text-accent px-3 py-1.5 text-xs font-medium transition-all cursor-pointer active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                  >
                    <Globe size={13} className="shrink-0" />
                    <span>{isWebFallbackSearched ? "Opening Web Research..." : "Search the web instead"}</span>
                  </button>
                )}
              </motion.div>
            )}
          </div>

          {/* Clickable Web Source Cards (Stage 3 only) */}
          {isDone && msg.sourceType === "web" && Array.isArray(msg.webCitations) && msg.webCitations.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex flex-wrap gap-2 pt-0.5"
            >
              {msg.webCitations.map((cit, idx) => {
                const indexNum = cit.index ?? idx + 1;
                const hostname = getHostname(cit.url);
                return (
                  <a
                    key={`${cit.url || idx}-${indexNum}`}
                    href={cit.url || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={cit.snippet || cit.title || hostname}
                    className="group/webcard flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border border-border-subtle bg-surface hover:border-accent/40 hover:bg-surface-elevated transition-all min-w-[180px] max-w-[250px] no-underline"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono font-semibold text-accent shrink-0">
                          [Web {indexNum}]
                        </span>
                        <span className="text-xs font-medium text-text-primary truncate">
                          {cit.title || hostname}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-muted truncate mt-0.5">
                        {hostname}
                      </div>
                    </div>
                    <ExternalLink
                      size={12}
                      className="text-text-muted group-hover/webcard:text-accent shrink-0 transition-colors"
                    />
                  </a>
                );
              })}
            </motion.div>
          )}

          {/* Per-Message Action Bar (Stage 3 only: Table-Safe Copy, TTS Speaker, Export) */}
          {isDone && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex items-center gap-1.5 pt-0.5 px-1 text-text-muted"
            >
              <button
                type="button"
                onClick={handleCopy}
                className="p-1 rounded hover:bg-surface-elevated text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                title="Copy answer (table-safe for Excel & Sheets)"
                aria-label="Copy answer"
              >
                {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              </button>

              <button
                type="button"
                onClick={handleToggleSpeech}
                className={`p-1 rounded transition-colors cursor-pointer ${
                  isSpeaking
                    ? "bg-accent-soft text-accent animate-pulse"
                    : "hover:bg-surface-elevated text-text-muted hover:text-text-primary"
                }`}
                title={isSpeaking ? "Stop reading" : "Read aloud"}
                aria-label={isSpeaking ? "Stop reading" : "Read aloud"}
              >
                {isSpeaking ? <Square size={12} /> : <Volume2 size={13} />}
              </button>

              {allowExport && (
                <ChatExportMenu
                  documentName={documentName}
                  messages={[msg]}
                  align="left"
                  direction="up"
                />
              )}

              {onAuditAnswer && Boolean((msg.content || "").trim()) && (
                <button
                  type="button"
                  onClick={() => onAuditAnswer(msg.content)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg hover:bg-[#D95D39]/10 text-text-muted hover:text-[#D95D39] border border-transparent hover:border-[#D95D39]/25 text-[11px] font-medium transition-colors cursor-pointer"
                  title="Verify every claim in this answer against your PDFs"
                  aria-label="Audit Answer"
                >
                  <ShieldCheck size={12} />
                  <span>Audit Answer</span>
                </button>
              )}

              <span className="font-mono text-[9px] text-text-muted ml-1">
                {msg.createdAt
                  ? new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "Just now"}
              </span>
            </motion.div>
          )}
        </div>
      </motion.div>
    );
  },
  (prev, next) => {
    return (
      prev.msg.id === next.msg.id &&
      prev.msg.content === next.msg.content &&
      prev.msg.status === next.msg.status &&
      prev.msg.isEdited === next.msg.isEdited &&
      prev.editingMessageId === next.editingMessageId &&
      prev.isStreamingMessage === next.isStreamingMessage &&
      prev.isSpeaking === next.isSpeaking &&
      prev.activeWordIndex === next.activeWordIndex &&
      prev.msg.citations === next.msg.citations &&
      prev.msg.sourceType === next.msg.sourceType &&
      prev.msg.canWebFallback === next.msg.canWebFallback &&
      prev.msg.fallbackQuery === next.msg.fallbackQuery &&
      prev.msg.linkedWebConversationId === next.msg.linkedWebConversationId &&
      prev.msg.webFallbackTriggered === next.msg.webFallbackTriggered &&
      prev.msg.webCitations === next.msg.webCitations &&
      prev.allowWebFallback === next.allowWebFallback &&
      prev.allowExport === next.allowExport &&
      prev.isProcessing === next.isProcessing
    );
  }
);

MessageBubble.displayName = "MessageBubble";

const EMPTY_ARRAY = [];

// -------------------------------------------------------------
// MAIN CHAT VIEW (VS CODE FLOATING BENTO ARCHITECTURE)
// -------------------------------------------------------------
export function ChatView() {
  const authStatus = useAuth((state) => state.authStatus);
  const selectedDocument = useDocumentStore((state) => state.selectedDocument);
  const setSelectedDocument = useDocumentStore((state) => state.setSelectedDocument);
  const selectedDocumentIds = useDocumentStore((state) => state.selectedDocumentIds) || EMPTY_ARRAY;
  const documentGroups = useDocumentStore((state) => state.documentGroups) || EMPTY_ARRAY;
  const activeGroupId = useDocumentStore((state) => state.activeGroupId);
  const handleFileUpload = useDocumentStore((state) => state.handleFileUpload);
  const rawDocuments = useDocumentStore((state) => state.documents);
  const documents = rawDocuments || EMPTY_ARRAY;
  const readyDocuments = useMemo(
    () => documents.filter((d) => d.status === "ready"),
    [documents]
  );
  const selectDocument = useDocumentStore((state) => state.selectDocument);
  const selectMultipleDocuments = useDocumentStore((state) => state.selectMultipleDocuments);
  const selectDocumentGroup = useDocumentStore((state) => state.selectDocumentGroup);
  const fetchDocumentGroups = useDocumentStore((state) => state.fetchDocumentGroups);
  const createDocumentGroup = useDocumentStore((state) => state.createDocumentGroup);
  const deleteDocumentGroup = useDocumentStore((state) => state.deleteDocumentGroup);
  const expandVectorTier = useDocumentStore((state) => state.expandVectorTier);
  const fetchSuggestedQuestions = useDocumentStore((state) => state.fetchSuggestedQuestions);
  const [isExpandingTier, setIsExpandingTier] = useState(false);

  const rawMessages = useChatStore((state) => state.messages);
  const messages = rawMessages || EMPTY_ARRAY;
  const sendMessage = useChatStore((state) => state.sendMessage);
  const branchToWebSearch = useChatStore((state) => state.branchToWebSearch);
  const openLinkedWebConversation = useChatStore((state) => state.openLinkedWebConversation);
  const backToOriginPdfChat = useChatStore((state) => state.backToOriginPdfChat);
  const workspaceMode = useChatStore((state) => state.workspaceMode);
  const setWorkspaceMode = useChatStore((state) => state.setWorkspaceMode);
  const webConversations = useChatStore((state) => state.webConversations) || EMPTY_ARRAY;
  const loadWebConversations = useChatStore((state) => state.loadWebConversations);
  const createWebSession = useChatStore((state) => state.createWebSession);
  const markMessageDone = useChatStore((state) => state.markMessageDone);
  const isProcessing = useChatStore((state) => state.isProcessing);
  const isStreaming = useChatStore((state) => state.isStreaming);
  const streamingMessageId = useChatStore((state) => state.streamingMessageId);
  const activeConversationId = useChatStore((state) => state.activeConversationId);
  const loadUserChatThreads = useChatStore((state) => state.loadUserChatThreads);
  const deleteChatSession = useChatStore((state) => state.deleteChatSession);
  const editMessagePrompt = useChatStore((state) => state.editMessagePrompt);
  const cancelGeneration = useChatStore((state) => state.cancelGeneration);
  const createSession = useChatStore((state) => state.createSession);
  const loadSessionMessages = useChatStore((state) => state.loadSessionMessages);
  const rawConversations = useChatStore((state) => state.conversations);
  const conversations = rawConversations || EMPTY_ARRAY;
  const pendingPrompt = useChatStore((state) => state.pendingPrompt);
  const setPendingPrompt = useChatStore((state) => state.setPendingPrompt);

  const user = useAuth((state) => state.user);
  const quota = useAuth((state) => state.quota);
  const useCustomKeys = useSettingsStore((state) => state.useCustomKeys);
  const quotaExhaustedInfo = useChatStore((state) => state.quotaExhaustedInfo);
  const setActiveSection = useUiStore((state) => state.setActiveSection);
  const openSettingsApiTab = useUiStore((state) => state.openSettingsApiTab);
  const pdfPreview = useUiStore((state) => state.pdfPreview);
  const openCitationPreview = useUiStore((state) => state.openCitationPreview);
  const closeCitationPreview = useUiStore((state) => state.closeCitationPreview);
  const triggerClaimAudit = useUiStore((state) => state.triggerClaimAudit);
  const isTutorialActive = useUiStore((state) => state.isTutorialActive);

  const isByokActive = Boolean(
    useCustomKeys || user?.byok?.enabled || user?.customLlmConfig?.useCustomKeys
  );
  const isUnlimitedPlan = user?.planTier === "unlimited" || isByokActive;
  const allowWebFallback = user?.features?.allowWebFallback !== false;
  const isDemoUser =
    String(user?.email || "").trim().toLowerCase() === "demo@gmail.com";
  const allowMultiPdfGroups =
    isDemoUser || user?.features?.allowMultiPdfGroups !== false;
  const allowExport = isDemoUser || user?.features?.allowExport !== false;
  const maxDocumentGroups = user?.limits?.maxDocumentGroups;

  const tokensUsed = user?.tokensUsedToday ?? quota?.tokens?.used ?? 0;
  const tokensLimit = user?.limits?.dailyTokenLimit ?? quota?.tokens?.limit ?? 0;
  const isQuotaLoading = !isUnlimitedPlan && tokensLimit <= 0;
  const tokensRemaining = isUnlimitedPlan
    ? Infinity
    : Math.max(0, tokensLimit - tokensUsed);
  const tokenPercent = isUnlimitedPlan
    ? 0
    : tokensLimit > 0
    ? Math.min(100, Math.round((tokensUsed / tokensLimit) * 100))
    : 0;
  const remainingPercent = isUnlimitedPlan
    ? 100
    : tokensLimit > 0
    ? Math.max(0, Math.min(100, Math.round((tokensRemaining / tokensLimit) * 100)))
    : 0;
  const isLimitReached =
    !isByokActive &&
    !isUnlimitedPlan &&
    ((tokensLimit > 0 && tokensUsed >= tokensLimit) || Boolean(quotaExhaustedInfo));
  const isNearLimit = !isUnlimitedPlan && tokensLimit > 0 && tokenPercent >= 80 && tokenPercent < 100;

  const quotaResetAt =
    quotaExhaustedInfo?.resetAt || user?.quotaResetAt || quota?.resetAt || null;
  const [countdownText, setCountdownText] = useState(() =>
    formatCountdownToReset(quotaResetAt)
  );

  useEffect(() => {
    if (!isLimitReached) return;
    const tick = () => setCountdownText(formatCountdownToReset(quotaResetAt));
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [isLimitReached, quotaResetAt]);

  const {
    speakingMessageId,
    activeWordIndex,
    speechRenderNodes,
    toggleMessageSpeech,
  } = useSpeechController();

  const [scopePopoverSource, setScopePopoverSource] = useState(null);
  const [quotaPopoverPinned, setQuotaPopoverPinned] = useState(false);
  const [quotaPopoverHovered, setQuotaPopoverHovered] = useState(false);
  const quotaPopoverRef = useRef(null);

  const isWebMode = workspaceMode === "web";

  const activeWebConversation = useMemo(
    () =>
      isWebMode
        ? webConversations.find(
            (c) => (c.id || c._id) === activeConversationId
          ) || null
        : null,
    [isWebMode, webConversations, activeConversationId]
  );

  const activeGroup = useMemo(
    () => documentGroups.find((g) => String(g.id) === String(activeGroupId)) || null,
    [documentGroups, activeGroupId]
  );

  const activeScopeCount =
    selectedDocumentIds.length > 0
      ? selectedDocumentIds.length
      : selectedDocument
      ? 1
      : 0;

  const activeScopeDocumentIds = useMemo(() => {
    if (selectedDocumentIds.length > 0) {
      return selectedDocumentIds.map(String);
    }
    if (activeGroup?.documentIds?.length > 0) {
      return activeGroup.documentIds.map(String);
    }
    if (selectedDocument) {
      return [String(selectedDocument.id || selectedDocument._id)];
    }
    return readyDocuments.map((d) => String(d.id || d._id));
  }, [selectedDocumentIds, activeGroup, selectedDocument, readyDocuments]);

  const activeScopeLabel = useMemo(() => {
    if (activeGroup) {
      const count = activeScopeCount || (activeGroup.documentIds || []).length;
      return `${activeGroup.name} (${count} PDFs)`;
    }
    if (activeScopeCount > 1) {
      return `${activeScopeCount} PDFs selected`;
    }
    return selectedDocument?.name || "";
  }, [activeGroup, activeScopeCount, selectedDocument?.name]);

  // Fetch saved document groups once authenticated
  useEffect(() => {
    if (authStatus !== "authenticated") return;
    fetchDocumentGroups();
  }, [authStatus, fetchDocumentGroups]);

  // Close quota popover on outside click
  useEffect(() => {
    if (!quotaPopoverPinned) return;
    const handlePointerDown = (e) => {
      if (quotaPopoverRef.current && !quotaPopoverRef.current.contains(e.target)) {
        setQuotaPopoverPinned(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [quotaPopoverPinned]);

  const [inputValue, setInputValue] = useState("");
  const [mobileSubView, setMobileSubView] = useState("chat");
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [isLoadingSessionsList, setIsLoadingSessionsList] = useState(false);
  const [showScrollBottomPill, setShowScrollBottomPill] = useState(false);

  // Split-pane & Citation preview states (backed by atomic Zustand pdfPreview state)
  const isPreviewOpen = pdfPreview.isOpen;
  const activeCitation = pdfPreview.activeCitation;
  const [activeCitationList, setActiveCitationList] = useState([]);
  const [isTreeOpen, setIsTreeOpen] = useState(false);
  const [splitRatio, setSplitRatio] = useState(50); // Initial 50%
  const [isLeftOverlayOpen, setIsLeftOverlayOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [isXlDesktop, setIsXlDesktop] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const splitContainerRef = useRef(null);
  const isDraggingRef = useRef(false);
  const scrollRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const uploadInputRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);
  const [isListening, setIsListening] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const lastLoadedDocId = useRef(null);

  // Responsive desktop detection (>= 1024px sidebar, >= 1536px side-by-side split view)
  useEffect(() => {
    const lgQuery = window.matchMedia("(min-width: 1024px)");
    const xxlQuery = window.matchMedia("(min-width: 1536px)");
    const syncViewport = () => {
      setIsDesktop(lgQuery.matches);
      setIsXlDesktop(xxlQuery.matches);
    };
    syncViewport();
    lgQuery.addEventListener("change", syncViewport);
    xxlQuery.addEventListener("change", syncViewport);
    return () => {
      lgQuery.removeEventListener("change", syncViewport);
      xxlQuery.removeEventListener("change", syncViewport);
    };
  }, []);

  // Citation selection handler (supports cross-PDF jumping by documentId or fileName)
  const handleSelectCitation = useCallback(
    (citation, list = []) => {
      if (!citation) return;
      const citedName = (citation.documentName || citation.fileName || "").toLowerCase();
      const matchedByName = !citation.documentId && citedName
        ? readyDocuments.find(
            (d) => (d.name || d.title || "").toLowerCase() === citedName
          )
        : null;
      const fallbackDocId =
        citation.documentId ||
        matchedByName?.id ||
        matchedByName?._id ||
        selectedDocument?.id ||
        selectedDocument?._id ||
        null;
      setIsTreeOpen(false);
      openCitationPreview({ ...citation, documentId: fallbackDocId });
      if (list && list.length > 0) {
        setActiveCitationList(list);
      }
    },
    [openCitationPreview, readyDocuments, selectedDocument]
  );

  // Inline citation badge [1], [2] click inside markdown message
  const handleSelectCitationBadge = useCallback(
    (citNum, msg) => {
      if (!msg?.citations || msg.citations.length === 0) return;
      const targetCit =
        msg.citations[citNum - 1] ||
        msg.citations.find(
          (c) => c.citationNumber === citNum || c.index === citNum
        ) ||
        msg.citations[0];

      if (targetCit) {
        handleSelectCitation(targetCit, msg.citations);
      }
    },
    [handleSelectCitation]
  );

  const handleClosePreview = useCallback(() => {
    closeCitationPreview();
    setIsLeftOverlayOpen(false);
  }, [closeCitationPreview]);

  const handleToggleExpandPreview = useCallback(() => {
    setSplitRatio((prev) => (prev <= 35 ? 50 : 30));
  }, []);

  // Mouse / Pointer Drag Logic for VS Code Gap-Channel Sash
  const handleDividerPointerDown = useCallback((e) => {
    e.preventDefault();
    isDraggingRef.current = true;
    setIsDragging(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    const handlePointerMove = (moveEvent) => {
      if (!isDraggingRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const newPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(70, Math.max(30, newPercent));
      setSplitRatio(clamped);
    };

    const handlePointerUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }, []);

  const handleResetSplit = useCallback(() => {
    setSplitRatio(50);
  }, []);

  // Scroll tracking & Sticky auto-scroll
  const handleFeedScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    const isNear = scrollHeight - scrollTop - clientHeight < 120;
    isNearBottomRef.current = isNear;
    if (isNear) {
      setShowScrollBottomPill(false);
    } else if (isProcessing || isStreaming) {
      setShowScrollBottomPill(true);
    }
  }, [isProcessing, isStreaming]);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
      setShowScrollBottomPill(false);
      isNearBottomRef.current = true;
    }
  }, []);

  useEffect(() => {
    const handle = requestAnimationFrame(() => {
      if (scrollRef.current) {
        if (!isNearBottomRef.current && (isProcessing || isStreaming)) {
          setShowScrollBottomPill(true);
        } else if (!isProcessing && !isStreaming) {
          setShowScrollBottomPill(false);
        }
      }
    });
    return () => cancelAnimationFrame(handle);
  }, [isProcessing, isStreaming]);

  useEffect(() => {
    if (isTutorialActive && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [isTutorialActive, messages]);

  useEffect(() => {
    if (!isTutorialActive && scrollRef.current && isNearBottomRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: isProcessing || isStreaming ? "auto" : "smooth",
      });
    }
  }, [messages, isProcessing, isStreaming, isTutorialActive]);

  const refreshedSuggestionsDocIdRef = useRef(null);

  // Refresh document-specific suggested questions when a ready document is opened
  useEffect(() => {
    const docId = selectedDocument?.id || selectedDocument?._id;
    if (selectedDocument?.isTutorialDummy || docId === "__tutorial_research_paper__") {
      return;
    }
    if (docId && selectedDocument?.status === "ready") {
      if (refreshedSuggestionsDocIdRef.current !== String(docId)) {
        refreshedSuggestionsDocIdRef.current = String(docId);
        fetchSuggestedQuestions(docId, true);
      }
    } else if (!docId) {
      refreshedSuggestionsDocIdRef.current = null;
    }
  }, [selectedDocument, fetchSuggestedQuestions]);

  // Background-prefetch PDF binary as soon as a document is selected
  useEffect(() => {
    const docId = selectedDocument?.id || selectedDocument?._id;
    if (selectedDocument?.isTutorialDummy || docId === "__tutorial_research_paper__") {
      return;
    }
    if (docId) {
      prefetchPdf(docId);
    }
  }, [selectedDocument]);

  // Sync threads on document change (PDF mode only)
  useEffect(() => {
    let isMounted = true;
    const loadSessions = async () => {
      if (selectedDocument && workspaceMode === "pdf") {
        const docId = selectedDocument.id || selectedDocument._id;
        if (selectedDocument?.isTutorialDummy || docId === "__tutorial_research_paper__") {
          lastLoadedDocId.current = docId;
          setIsLoadingSessionsList(false);
          setMobileSubView("chat");
          return;
        }
        if (lastLoadedDocId.current !== docId) {
          setIsLoadingSessionsList(true);
          try {
            await loadUserChatThreads(docId);
          } finally {
            if (isMounted) setIsLoadingSessionsList(false);
          }
          lastLoadedDocId.current = docId;
        }
        setMobileSubView("chat");
      } else if (!selectedDocument) {
        lastLoadedDocId.current = null;
      }
    };

    loadSessions();
    return () => {
      isMounted = false;
    };
  }, [selectedDocument, workspaceMode, loadUserChatThreads]);

  // Stop SpeechRecognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleToggleVoice = useCallback(() => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      toast.error("Voice-to-Text is not supported in this browser.");
      return;
    }

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results || [])
        .map((r) => r[0]?.transcript || "")
        .join(" ")
        .trim();
      if (transcript) {
        setInputValue((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      toast.error("Voice recognition could not capture audio.");
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }, [isListening]);

  // Synchronize 1-Click Starter Prompts from Overview
  useEffect(() => {
    if (pendingPrompt) {
      const promptToApply = pendingPrompt;
      setPendingPrompt(null);
      const timer = setTimeout(() => {
        setInputValue(promptToApply);
        if (textareaRef.current) {
          textareaRef.current.focus();
        }
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [pendingPrompt, setPendingPrompt]);

  const handleBranchToWebSearch = useCallback(
    ({ originMessageId, query }) => {
      branchToWebSearch({
        originMessageId,
        query,
        originConversationId: activeConversationId,
        originDocumentId: selectedDocument?.id || selectedDocument?._id || null,
        originDocumentName: activeScopeLabel || selectedDocument?.name || "",
      });
    },
    [branchToWebSearch, activeConversationId, selectedDocument, activeScopeLabel]
  );

  const handleSendPrompt = useCallback(
    (promptText) => {
      const text = String(promptText || "").trim();
      if (!text || isProcessing) return;
      if (!isWebMode && selectedDocument?.status !== "ready") return;
      sendMessage(
        text,
        null,
        isWebMode ? { searchMode: "web", conversationType: "web" } : {}
      );
      setInputValue("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    },
    [isProcessing, isWebMode, selectedDocument, sendMessage]
  );

  const handleSend = useCallback(() => {
    if (!inputValue.trim() || isProcessing) return;
    if (!isWebMode && selectedDocument?.status !== "ready") return;
    handleSendPrompt(inputValue.trim());
  }, [inputValue, isProcessing, isWebMode, selectedDocument, handleSendPrompt]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const sampleQuestions = useMemo(
    () => [
      "Synthesize core architecture & hypotheses",
      "List empirical proofs and metrics referenced",
      "Extract formula constraints & edge cases",
      "Draft comprehensive exam revision summary",
    ],
    []
  );

  const questions = useMemo(() => {
    const docQuestions = selectedDocument?.suggestedQuestions;
    if (Array.isArray(docQuestions) && docQuestions.length > 0) {
      return docQuestions
        .slice(0, 4)
        .map((q) => normalizeMathGlyphs(String(q || "")));
    }
    return sampleQuestions;
  }, [selectedDocument?.suggestedQuestions, sampleQuestions]);

  const renderQuotaRing = () => {
    const isQuotaOpen = quotaPopoverPinned || quotaPopoverHovered;
    const radius = 9;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - remainingPercent / 100);

    return (
      <div
        ref={quotaPopoverRef}
        className="relative flex items-center"
        onMouseEnter={() => setQuotaPopoverHovered(true)}
        onMouseLeave={() => setQuotaPopoverHovered(false)}
      >
        <button
          type="button"
          onClick={() => setQuotaPopoverPinned((prev) => !prev)}
          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-elevated transition-colors cursor-pointer"
          aria-label="Token quota details"
          title={
            isUnlimitedPlan
              ? "Unlimited tokens"
              : isQuotaLoading
              ? "Loading token quota..."
              : `${tokensRemaining.toLocaleString()} / ${tokensLimit.toLocaleString()} tokens left`
          }
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            className="-rotate-90"
          >
            <circle
              cx="12"
              cy="12"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              className="text-border-subtle"
            />
            <circle
              cx="12"
              cy="12"
              r={radius}
              fill="none"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className={`transition-all duration-300 ${
                isLimitReached
                  ? "stroke-rose-500"
                  : isNearLimit
                  ? "stroke-amber-500"
                  : "stroke-accent"
              }`}
            />
          </svg>
        </button>

        {isQuotaOpen && (
          <div className="absolute bottom-full left-0 mb-2 z-50 w-60 bg-surface border border-border-subtle rounded-xl shadow-lg p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-text-primary">
                Token Quota
              </span>
              <span className="font-mono text-[11px] font-bold text-accent">
                {isUnlimitedPlan
                  ? "Unlimited"
                  : isQuotaLoading
                  ? "Loading..."
                  : `${remainingPercent}% left`}
              </span>
            </div>
            <p className="font-mono text-[11px] text-text-secondary tabular-nums">
              {isUnlimitedPlan
                ? `${tokensUsed.toLocaleString()} used today • Unlimited`
                : isQuotaLoading
                ? "Fetching plan limits..."
                : `${tokensRemaining.toLocaleString()} / ${tokensLimit.toLocaleString()} tokens left`}
            </p>
            <p className="font-mono text-[10px] text-text-muted">
              Plan: {(user?.planTier || "free").toUpperCase()} • Resets: {quota?.resetDate || "Daily"}
            </p>
            {isLimitReached && (
              <button
                type="button"
                onClick={() => {
                  setQuotaPopoverPinned(false);
                  openSettingsApiTab();
                }}
                className="w-full mt-1 py-1 px-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-500 font-semibold text-[11px] hover:bg-rose-500/15 transition-colors cursor-pointer text-left"
              >
                Add custom API key in Settings →
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderGlowingComposer = (isHero = false) => (
    <div className="relative w-full">
      <div className="p-[1.5px] rounded-[26px] ai-glow-border shadow-sm w-full">
        <div className="rounded-[24.5px] bg-surface px-3.5 pt-3 pb-2.5 flex flex-col gap-2">
          <textarea
            ref={textareaRef}
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
            }}
            onKeyDown={handleKeyDown}
            disabled={isLimitReached || (!isWebMode && !selectedDocument) || isProcessing}
            placeholder={
              isLimitReached
                ? "Daily free tokens exhausted..."
                : isWebMode
                ? "Search the web with live citations..."
                : activeScopeCount > 1
                ? `Ask across ${activeScopeCount} PDFs...`
                : selectedDocument
                ? "Ask anything about this PDF..."
                : "Select a document in the vault to begin..."
            }
            rows={isHero ? 2 : 1}
            className="w-full bg-transparent px-1 py-1 text-sm text-text-primary placeholder:text-text-muted focus:outline-none resize-none max-h-36 disabled:opacity-40 leading-relaxed font-normal"
          />

        <div className="flex items-center justify-between gap-2 pt-1">
          {/* Left: Attach PDF, Multi-PDF/Group Scope Selector, and Circular Quota Ring */}
          <div className="flex items-center gap-1 relative">
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="w-8 h-8 rounded-full flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer"
              title="Upload PDF"
              aria-label="Upload PDF"
            >
              <Paperclip size={16} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setScopePopoverSource((prev) =>
                    prev === "composer" ? null : "composer"
                  )
                }
                disabled={readyDocuments.length === 0}
                className="min-h-[36px] px-2.5 rounded-full flex items-center gap-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer disabled:opacity-40"
                title="Select PDFs or Document Group"
                aria-label="Select PDFs or Document Group"
              >
                {activeGroup || activeScopeCount > 1 ? (
                  <Layers size={15} className="text-accent shrink-0" />
                ) : (
                  <FileText size={15} className={selectedDocument ? "text-accent shrink-0" : "shrink-0"} />
                )}
                {activeScopeLabel && (
                  <span className="hidden sm:inline text-[11px] font-medium text-text-secondary truncate max-w-[160px]">
                    {activeScopeLabel}
                  </span>
                )}
              </button>

              <DocumentScopePopover
                isOpen={scopePopoverSource === "composer"}
                onClose={() => setScopePopoverSource(null)}
                readyDocuments={readyDocuments}
                selectedDocumentIds={selectedDocumentIds}
                documentGroups={documentGroups}
                activeGroupId={activeGroupId}
                onApplyMulti={(ids) => selectMultipleDocuments(ids)}
                onSelectGroup={(group) => selectDocumentGroup(group)}
                onCreateGroup={createDocumentGroup}
                onDeleteGroup={deleteDocumentGroup}
                allowMultiPdfGroups={allowMultiPdfGroups}
                maxDocumentGroups={maxDocumentGroups}
                direction="up"
                align="left"
              />
            </div>

            {renderQuotaRing()}
          </div>

          {/* Right: Voice-to-Text Mic + Circular Send Arrow */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleVoice}
              disabled={!selectedDocument || isProcessing}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-35 ${
                isListening
                  ? "bg-accent/15 text-accent ring-2 ring-accent/40 animate-pulse"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface-elevated"
              }`}
              title={isListening ? "Stop voice input" : "Voice-to-Text"}
              aria-label={isListening ? "Stop voice input" : "Voice-to-Text"}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            {isProcessing ? (
              <button
                type="button"
                onClick={cancelGeneration}
                className="w-9 h-9 rounded-full bg-accent-soft hover:bg-accent-soft/80 text-accent flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                title="Stop generating"
                aria-label="Stop generating response"
              >
                <StopCircle size={17} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSend}
                disabled={
                  isLimitReached ||
                  !inputValue.trim() ||
                  (!isWebMode &&
                    (!selectedDocument || selectedDocument.status !== "ready"))
                }
                className="w-9 h-9 rounded-full bg-accent text-accent-fg flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer active:scale-95 shadow-xs"
                title="Send message"
                aria-label="Send message"
              >
                <ArrowUp size={17} strokeWidth={2.4} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>

      {/* Red-tinted frosted-glass quota lock overlay when daily tokens exhausted */}
      {isLimitReached && (
        <div className="absolute inset-0 z-20 rounded-[26px] bg-red-950/75 border border-red-500/40 backdrop-blur-md px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-red-50 shadow-lg">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/25 border border-red-400/40 text-red-100 font-mono text-[10px] font-bold uppercase tracking-wider">
                <Lock size={11} />
                <span>Daily Free Tokens Exhausted</span>
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-red-200 tabular-nums">
                <Clock size={12} />
                <span>Refills in {countdownText}</span>
              </span>
            </div>
            <p className="text-[11.5px] text-red-100/90 leading-snug">
              Connect your own Groq, OpenAI, Gemini, or Claude key to continue chatting immediately.
            </p>
          </div>

          <button
            type="button"
            onClick={openSettingsApiTab}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-red-950 hover:bg-red-50 text-xs font-bold shadow-sm active:scale-[0.98] transition-all cursor-pointer shrink-0"
          >
            <KeyRound size={13} />
            <span>Use Your Own API Key</span>
            <ArrowRight size={13} />
          </button>
        </div>
      )}
    </div>
  );

  // Common Sidebar Content Component (Curved Bento Style)
  const renderSidebarContent = () => (
    <div className="flex flex-col h-full min-h-0 bg-surface">
      {/* Workspace Mode Switcher: PDF Library vs Web Research */}
      <div className="px-3 pt-3 pb-2 border-b border-border-subtle shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-elevated border border-border-subtle">
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode("pdf");
              if (selectedDocument) {
                const docId = selectedDocument.id || selectedDocument._id;
                lastLoadedDocId.current = null;
                loadUserChatThreads(docId);
              }
            }}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
              !isWebMode
                ? "bg-surface text-text-primary shadow-2xs border border-border-subtle"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <FileText size={12} className={!isWebMode ? "text-accent" : ""} />
            <span className="truncate">PDF Vault</span>
          </button>
          <button
            type="button"
            disabled={!allowWebFallback && !isWebMode}
            onClick={async () => {
              if (!allowWebFallback) return;
              setWorkspaceMode("web");
              setIsLoadingSessionsList(true);
              try {
                await loadWebConversations(true);
              } finally {
                setIsLoadingSessionsList(false);
              }
            }}
            title={
              allowWebFallback
                ? "External web-grounded research"
                : "Web Research is disabled on your current plan"
            }
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              isWebMode
                ? "bg-surface text-accent shadow-2xs border border-accent/25"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Globe size={12} className={isWebMode ? "text-accent" : ""} />
            <span className="truncate">Web</span>
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="p-3.5 border-b border-border-subtle shrink-0">
        <AnimatePresence mode="wait">
          {isWebMode ? (
            <motion.div
              key="web-header"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="flex items-center justify-between gap-2"
            >
              <div>
                <h2 className="text-xs font-extrabold tracking-tight text-text-primary uppercase">
                  Web Research
                </h2>
                <p className="font-mono text-[9px] text-text-muted">
                  External web-grounded threads
                </p>
              </div>
              <button
                type="button"
                onClick={() => createWebSession("New Web Research")}
                className="flex items-center gap-1 font-mono text-[9px] font-bold bg-accent/10 hover:bg-accent/15 border border-accent/30 text-accent px-2 py-1 rounded-lg transition-all duration-150 cursor-pointer active:scale-[0.98]"
              >
                <span>+ New Web Search</span>
              </button>
            </motion.div>
          ) : !selectedDocument ? (
            <motion.div
              key="files-header"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="flex items-center justify-between"
            >
              <div>
                <h2 className="text-xs font-extrabold tracking-tight text-text-primary uppercase">
                  Documents
                </h2>
                <p className="font-mono text-[9px] text-text-muted">
                  Select document to query
                </p>
              </div>
              <button
                type="button"
                data-nexo-target="upload-pdf"
                onClick={() => uploadInputRef.current?.click()}
                className="p-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle text-text-secondary hover:text-text-primary rounded-xl transition-all duration-150 cursor-pointer active:scale-[0.98]"
                title="Upload Document"
              >
                <Upload size={14} />
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="threads-header"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDocument(null);
                    setMobileSubView("files");
                  }}
                  className="flex items-center gap-1 font-mono text-[10px] font-bold text-text-muted hover:text-accent transition-colors duration-150 cursor-pointer group active:scale-[0.98]"
                >
                  <ChevronLeft
                    size={13}
                    className="group-hover:-translate-x-0.5 transition-transform"
                  />
                  <span>Switch Document</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    createSession(selectedDocument.id || selectedDocument._id)
                  }
                  className="flex items-center gap-1 font-mono text-[9px] font-bold bg-surface-elevated hover:bg-surface border border-border-subtle text-text-primary hover:text-accent px-2 py-1 rounded-lg transition-all duration-150 cursor-pointer active:scale-[0.98]"
                >
                  <span>+ New Chat</span>
                </button>
              </div>

              {/* Selected File Card */}
              <div className="p-2.5 bg-surface-elevated border border-border-subtle rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-citation-bg border border-citation-border flex items-center justify-center text-citation-accent shrink-0">
                      <FileText size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-xs font-bold text-text-primary truncate"
                        title={selectedDocument.name}
                      >
                        {selectedDocument.name}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono text-[9px] font-semibold text-text-muted">
                          {selectedDocument.pages || 1} pgs
                        </span>
                        <span className="text-border-subtle">•</span>
                        <span className="font-mono text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                          {selectedDocument.vectorTier &&
                          selectedDocument.vectorTier !== "100%" &&
                          selectedDocument.vectorTier !== "complete"
                            ? `Indexed ${selectedDocument.vectorTier} • p.1–${
                                selectedDocument.indexedPageCount || 0
                              } of ${
                                selectedDocument.totalPageCount ||
                                selectedDocument.pages ||
                                1
                              }`
                            : "Ready"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                {selectedDocument.status === "ready" &&
                  selectedDocument.vectorTier &&
                  selectedDocument.vectorTier !== "100%" &&
                  selectedDocument.vectorTier !== "complete" && (
                    <button
                      type="button"
                      disabled={isExpandingTier}
                      onClick={async () => {
                        const docId = selectedDocument.id || selectedDocument._id;
                        if (!docId || isExpandingTier) return;
                        setIsExpandingTier(true);
                        try {
                          await expandVectorTier(docId);
                        } finally {
                          setIsExpandingTier(false);
                        }
                      }}
                      className="w-full py-1 px-2.5 rounded-lg border border-accent/50 text-accent hover:bg-accent hover:text-accent-fg text-[10px] font-mono font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isExpandingTier ? (
                        <>
                          <Loader2 size={11} className="animate-spin" />
                          <span>Indexing next 25%...</span>
                        </>
                      ) : (
                        <>
                          <Plus size={11} />
                          <span>Index +25%</span>
                        </>
                      )}
                    </button>
                  )}
                <div className="flex items-center gap-1.5 pt-1 border-t border-border-subtle/60">
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectCitation({
                        documentId: selectedDocument.id || selectedDocument._id,
                        fileName: selectedDocument.name,
                        pageNumber: 1,
                        pageCount: selectedDocument.pages || selectedDocument.totalPageCount,
                        initialViewMode: "preview",
                      })
                    }
                    className="flex-1 py-1 px-2 rounded-lg bg-surface hover:bg-surface-elevated border border-border-subtle text-[10px] font-semibold text-text-primary transition-colors cursor-pointer text-center"
                  >
                    Preview PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeCitationPreview();
                      setIsTreeOpen(true);
                    }}
                    className="flex-1 py-1 px-2 rounded-lg bg-accent-soft hover:bg-accent/20 border border-accent/25 text-[10px] font-semibold text-accent transition-colors cursor-pointer text-center"
                  >
                    Structure Tree
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* List */}
      <div
        className="flex-1 overflow-y-auto no-scrollbar p-2 space-y-1"
        data-lenis-prevent
      >
        {isWebMode ? (
          isLoadingSessionsList ? (
            <SessionListSkeleton />
          ) : webConversations.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <Globe size={22} className="mx-auto text-accent/80" />
              <p className="text-xs font-bold text-text-primary">
                No Web Research Yet
              </p>
              <p className="font-mono text-[9px] text-text-muted">
                Click + New Web Search or branch from any PDF abstention.
              </p>
            </div>
          ) : (
            webConversations.map((thread) => {
              const threadId = thread.id || thread._id;
              const isActive = threadId === activeConversationId;

              return (
                <div
                  key={threadId}
                  className={`group relative rounded-xl border transition-all duration-150 ${
                    isActive
                      ? "bg-accent-soft border-accent/30 text-accent font-semibold shadow-2xs"
                      : "bg-transparent border-transparent hover:bg-surface-elevated/80 hover:border-border-subtle"
                  }`}
                >
                  <button
                    type="button"
                    onClick={async () => {
                      if (!isActive) {
                        setIsLoadingSession(true);
                        try {
                          await loadSessionMessages(threadId);
                        } finally {
                          setIsLoadingSession(false);
                        }
                      }
                      setMobileSubView("chat");
                    }}
                    className="w-full text-left p-2.5 pr-8 flex items-start gap-2 cursor-pointer active:scale-[0.98] min-w-0"
                  >
                    {isActive && (
                      <span className="w-1 h-4 mt-0.5 rounded-full bg-[#D95D39] shrink-0" />
                    )}
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <span
                        className={`text-xs truncate ${
                          isActive ? "text-accent font-bold" : "text-text-primary font-medium"
                        }`}
                      >
                        {thread.title || "Web Research"}
                      </span>
                      {thread.originDocumentName && (
                        <span className="inline-flex items-center gap-1 self-start px-1.5 py-0.5 rounded-md bg-surface-elevated border border-border-subtle text-[9px] font-medium text-text-secondary max-w-full truncate">
                          <FileText size={9} className="text-accent shrink-0" />
                          <span className="truncate">{thread.originDocumentName}</span>
                        </span>
                      )}
                      <span className="font-mono text-[9px] text-text-muted truncate">
                        {thread.updatedAt
                          ? new Date(thread.updatedAt).toLocaleDateString([], {
                              month: "short",
                              day: "numeric",
                            })
                          : "Recent"}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteChatSession(threadId);
                    }}
                    className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-accent rounded-md hover:bg-accent-soft cursor-pointer active:scale-[0.98]"
                    title="Delete Web Research"
                    aria-label="Delete Web Research"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })
          )
        ) : !selectedDocument ? (
          readyDocuments.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <Folder size={22} className="mx-auto text-text-muted" />
              <p className="text-xs font-bold text-text-primary">
                No Ready Documents
              </p>
              <p className="font-mono text-[9px] text-text-muted">
                Upload a PDF in Documents view and wait for indexing to finish.
              </p>
            </div>
          ) : (
            readyDocuments.map((doc) => (
              <button
                type="button"
                key={doc.id || doc._id}
                data-companion-pdf
                data-companion-label={doc.name}
                onClick={() => selectDocument(doc)}
                className="w-full text-left p-2 rounded-xl border border-transparent hover:border-border-subtle hover:bg-surface-elevated transition-all duration-150 flex items-center justify-between group cursor-pointer active:scale-[0.98]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-surface-elevated flex items-center justify-center text-text-secondary group-hover:text-accent group-hover:bg-accent-soft transition-colors duration-150 shrink-0">
                    <FileText size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-primary truncate group-hover:text-accent transition-colors duration-150">
                      {doc.name}
                    </p>
                    <p className="font-mono text-[9px] text-text-muted">
                      {doc.size || "PDF File"}
                    </p>
                  </div>
                </div>
              </button>
            ))
          )
        ) : isLoadingSessionsList ? (
          <SessionListSkeleton />
        ) : conversations.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <MessageSquare size={20} className="mx-auto text-text-muted" />
            <p className="text-xs font-bold text-text-primary">
              No Active Threads
            </p>
            <p className="font-mono text-[9px] text-text-muted">
              Click + New Chat to query this document.
            </p>
          </div>
        ) : (
          conversations.map((thread) => {
            const threadId = thread.id || thread._id;
            const isActive = threadId === activeConversationId;

            return (
              <div
                key={threadId}
                className={`group relative rounded-xl border transition-all duration-150 ${
                  isActive
                    ? "bg-accent-soft border-accent/30 text-accent font-semibold shadow-2xs"
                    : "bg-transparent border-transparent hover:bg-surface-elevated/80 hover:border-border-subtle"
                }`}
              >
                <button
                  type="button"
                  onClick={async () => {
                    if (!isActive) {
                      setIsLoadingSession(true);
                      try {
                        await loadSessionMessages(threadId);
                      } finally {
                        setIsLoadingSession(false);
                      }
                    }
                    setMobileSubView("chat");
                  }}
                  className="w-full text-left p-2.5 pr-8 flex items-start gap-2 cursor-pointer active:scale-[0.98] min-w-0"
                >
                  {isActive && (
                    <span className="w-1 h-4 mt-0.5 rounded-full bg-[#D95D39] shrink-0" />
                  )}
                  <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <span
                      className={`text-xs truncate ${
                        isActive ? "text-accent font-bold" : "text-text-primary font-medium"
                      }`}
                  >
                    {thread.title || "Thread Session"}
                  </span>
                  <span className="font-mono text-[9px] text-text-muted truncate">
                    {thread.lastMessage || "No messages recorded"}
                  </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteChatSession(threadId);
                  }}
                  className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-accent rounded-md hover:bg-accent-soft cursor-pointer active:scale-[0.98]"
                  title="Delete Thread"
                  aria-label="Delete Thread"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const fallbackCitation = useMemo(() => {
    const docId = selectedDocument?.id || selectedDocument?._id;
    if (!docId) return null;
    return {
      documentId: docId,
      fileName: selectedDocument?.name || "Document.pdf",
      pageNumber: 1,
      pageCount:
        selectedDocument?.pages || selectedDocument?.totalPageCount || 1,
    };
  }, [
    selectedDocument?.id,
    selectedDocument?._id,
    selectedDocument?.name,
    selectedDocument?.pages,
    selectedDocument?.totalPageCount,
  ]);

  const isSplitPreviewActive = Boolean(
    ((isPreviewOpen && activeCitation) || isTreeOpen) && isXlDesktop
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="flex h-full min-h-0 w-full overflow-hidden select-none relative gap-3"
    >
      {/* ========================================================= */}
      {/* ZONE A: LEFT PDFS & CONVERSATIONS PANEL (BENTO CARD)      */}
      {/* ========================================================= */}
      {/* 1. Normal Docked Mode (when preview is closed) */}
      {!isSplitPreviewActive && (
        <aside
          className={`w-full lg:w-72 xl:w-80 h-full rounded-2xl border border-border-subtle bg-surface shadow-xs overflow-hidden flex flex-col shrink-0 transition-[transform,opacity,colors] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            selectedDocument
              ? mobileSubView === "chat"
                ? "hidden lg:flex"
                : "flex"
              : "flex"
          }`}
        >
          {renderSidebarContent()}
        </aside>
      )}

      {/* 2. Split-Preview Mode: Slim Vertical Rail (Desktop w-12 / 48px Bento Card) */}
      {isSplitPreviewActive && (
        <aside className="w-12 h-full rounded-2xl border border-border-subtle bg-surface shadow-xs overflow-hidden flex flex-col items-center py-3 shrink-0 z-20 justify-between transition-[transform,opacity,colors] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
          <div className="flex flex-col items-center gap-3">
            {/* Expand Sidebar Button */}
            <button
              type="button"
              onClick={() => setIsLeftOverlayOpen(!isLeftOverlayOpen)}
              className={`p-2 rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                isLeftOverlayOpen
                  ? "bg-accent-soft text-accent border border-accent/30"
                  : "bg-surface-elevated hover:bg-surface text-text-secondary hover:text-text-primary border-border-subtle"
              }`}
              title="Expand Sidebar (Overlay over Chat)"
              aria-label="Expand sidebar overlay"
            >
              <PanelLeftOpen size={16} />
            </button>

            <div className="w-5 h-px bg-border-subtle my-0.5" />

            {/* Active Document Mini Icon */}
            {selectedDocument && (
              <button
                type="button"
                onClick={() => setIsLeftOverlayOpen(true)}
                className="p-2 bg-citation-bg border border-citation-border text-citation-accent rounded-xl hover:scale-105 transition-all duration-150 cursor-pointer"
                title={`Active: ${selectedDocument.name}`}
              >
                <FileText size={15} />
              </button>
            )}

            {/* Switch Doc Mini Icon */}
            <button
              type="button"
              onClick={() => {
                setSelectedDocument(null);
                setIsLeftOverlayOpen(true);
              }}
              className="p-2 text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-xl transition-all duration-150 cursor-pointer active:scale-[0.98]"
              title="Switch Document"
            >
              <ArrowLeftRight size={14} />
            </button>

            {/* + New Chat Mini Icon */}
            {selectedDocument && (
              <button
                type="button"
                onClick={() =>
                  createSession(selectedDocument.id || selectedDocument._id)
                }
                className="p-2 text-text-muted hover:text-accent hover:bg-accent-soft rounded-xl transition-all duration-150 cursor-pointer active:scale-[0.98]"
                title="New Chat Session"
              >
                <Plus size={15} />
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Floating Overlay Drawer over Chat (when user expands slim rail) */}
      <AnimatePresence>
        {isSplitPreviewActive && isLeftOverlayOpen && (
          <>
            {/* Scrim backdrop over chat container without heavy blur */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setIsLeftOverlayOpen(false)}
              className="absolute inset-0 z-30 bg-black/25 dark:bg-black/50 rounded-xl"
            />

            {/* Floating Drawer Card with smooth 60fps GPU slide */}
            <motion.aside
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -20, opacity: 0 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="absolute left-0 top-0 bottom-0 z-40 w-72 xl:w-80 rounded-xl border border-border-subtle bg-surface shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Overlay Top Bar with Close Button */}
              <div className="h-11 px-3.5 bg-surface-elevated border-b border-border-subtle flex items-center justify-between shrink-0">
                <span className="font-mono text-[10px] font-bold text-text-muted uppercase tracking-wider">
                  Documents & Chats
                </span>
                <button
                  type="button"
                  onClick={() => setIsLeftOverlayOpen(false)}
                  className="p-1 text-text-muted hover:text-text-primary hover:bg-surface rounded-lg transition-colors duration-150 cursor-pointer active:scale-95"
                  title="Close"
                >
                  <PanelLeftClose size={15} />
                </button>
              </div>

              {/* Sidebar Content inside Drawer */}
              <div className="flex-1 min-h-0 overflow-hidden">
                {renderSidebarContent()}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* SPLIT-PANE WORKSPACE CONTAINER (ZONES B, C, D)            */}
      {/* ========================================================= */}
      <div
        ref={splitContainerRef}
        className="flex-1 flex h-full min-h-0 w-full overflow-hidden relative"
      >
        {/* ========================================================= */}
        {/* ZONE B: CHAT PANE (CURVED BENTO CARD)                     */}
        {/* ========================================================= */}
        <section
          style={{
            width: isSplitPreviewActive ? `calc(${splitRatio}% - 5px)` : "100%",
          }}
          className={`rounded-2xl border border-border-subtle bg-surface shadow-xs overflow-hidden flex flex-col h-full min-h-0 min-w-0 relative ${
            isSplitPreviewActive ? "shrink-0" : ""
          } ${
            isDragging
              ? "transition-none"
              : "transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          } ${
            selectedDocument && mobileSubView === "files"
              ? "hidden lg:flex"
              : "flex"
          }`}
        >
          {/* Mobile Viewport Header */}
          {(selectedDocument || isWebMode) && (
            <div className="lg:hidden flex items-center justify-between px-3 py-2 border-b border-border-subtle bg-surface/95 shrink-0 relative">
              <button
                type="button"
                onClick={() => setMobileSubView("files")}
                className="flex items-center gap-1 font-mono text-[10px] font-bold text-text-secondary"
              >
                <ChevronLeft size={14} />
                <span>{isWebMode ? "WEB_RESEARCH" : "VAULT_INDEX"}</span>
              </button>
              <div className="flex items-center gap-2 min-w-0">
                {isWebMode ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/10 border border-accent/25 text-xs font-semibold text-accent truncate max-w-[190px]">
                    <Globe size={12} className="shrink-0" />
                    <span className="truncate">Web Research</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setScopePopoverSource((prev) =>
                        prev === "mobile-header" ? null : "mobile-header"
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-surface-elevated border border-border-subtle text-xs font-semibold text-text-primary truncate max-w-[170px] cursor-pointer"
                  >
                    {activeGroup || activeScopeCount > 1 ? (
                      <Folder size={12} className="text-accent shrink-0" />
                    ) : (
                      <FileText size={12} className="text-accent shrink-0" />
                    )}
                    <span className="truncate">{activeScopeLabel}</span>
                    <ChevronDown size={11} className="text-text-muted shrink-0" />
                  </button>
                )}
                {!isWebMode && selectedDocument && (
                  <button
                    type="button"
                    data-nexo-target="structure-tree"
                    onClick={() => {
                      if (isTreeOpen) {
                        setIsTreeOpen(false);
                      } else {
                        closeCitationPreview();
                        setIsTreeOpen(true);
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                      isTreeOpen
                        ? "bg-[#D95D39]/12 border-[#D95D39]/40 text-[#D95D39]"
                        : "bg-surface-elevated border-border-subtle text-text-primary"
                    }`}
                    title="Toggle Document Structure Tree"
                  >
                    <Network size={12} className={isTreeOpen ? "text-[#D95D39]" : "text-accent"} />
                    <span className="hidden sm:inline">Structure Tree</span>
                  </button>
                )}
                {allowExport && messages.length > 0 && (
                  <ChatExportMenu
                    documentName={
                      isWebMode
                        ? activeWebConversation?.title || "Web Research"
                        : activeScopeLabel || selectedDocument?.name
                    }
                    messages={messages}
                    align="right"
                    direction="down"
                  />
                )}
              </div>
              {!isWebMode && (
                <DocumentScopePopover
                  isOpen={scopePopoverSource === "mobile-header"}
                  onClose={() => setScopePopoverSource(null)}
                  readyDocuments={readyDocuments}
                  selectedDocumentIds={selectedDocumentIds}
                  documentGroups={documentGroups}
                  activeGroupId={activeGroupId}
                  onApplyMulti={(ids) => selectMultipleDocuments(ids)}
                  onSelectGroup={(group) => selectDocumentGroup(group)}
                  onCreateGroup={createDocumentGroup}
                  onDeleteGroup={deleteDocumentGroup}
                  allowMultiPdfGroups={allowMultiPdfGroups}
                  maxDocumentGroups={maxDocumentGroups}
                  direction="down"
                  align="right"
                />
              )}
            </div>
          )}

          {/* Desktop Chat Top Bar with Multi-PDF/Group Scope Pill or Web Research Pill & Export */}
          {(selectedDocument || isWebMode) && (
            <div className="hidden lg:flex items-center justify-between px-4 py-2 border-b border-border-subtle bg-surface shrink-0">
              {isWebMode ? (
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-accent/10 border border-accent/25 text-xs font-semibold text-accent">
                  <Globe size={13} className="shrink-0" />
                  <span>Web Research • External Sources</span>
                </div>
              ) : (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setScopePopoverSource((prev) =>
                        prev === "header" ? null : "header"
                      )
                    }
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface-elevated hover:bg-surface border border-border-subtle hover:border-accent/40 text-xs font-semibold text-text-primary transition-colors cursor-pointer"
                    title="Switch PDFs or Document Group"
                  >
                    {activeGroup || activeScopeCount > 1 ? (
                      <Folder size={13} className="text-accent shrink-0" />
                    ) : (
                      <FileText size={13} className="text-accent shrink-0" />
                    )}
                    <span className="truncate max-w-[300px]">
                      {activeScopeLabel}
                    </span>
                    <ChevronDown size={12} className="text-text-muted shrink-0" />
                  </button>

                  <DocumentScopePopover
                    isOpen={scopePopoverSource === "header"}
                    onClose={() => setScopePopoverSource(null)}
                    readyDocuments={readyDocuments}
                    selectedDocumentIds={selectedDocumentIds}
                    documentGroups={documentGroups}
                    activeGroupId={activeGroupId}
                    onApplyMulti={(ids) => selectMultipleDocuments(ids)}
                    onSelectGroup={(group) => selectDocumentGroup(group)}
                    onCreateGroup={createDocumentGroup}
                    onDeleteGroup={deleteDocumentGroup}
                    allowMultiPdfGroups={allowMultiPdfGroups}
                    maxDocumentGroups={maxDocumentGroups}
                    direction="down"
                    align="left"
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                {!isWebMode && selectedDocument && (
                  <button
                    type="button"
                    data-nexo-target="structure-tree"
                    onClick={() => {
                      if (isTreeOpen) {
                        setIsTreeOpen(false);
                      } else {
                        closeCitationPreview();
                        setIsTreeOpen(true);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                      isTreeOpen
                        ? "bg-[#D95D39]/12 border-[#D95D39]/40 text-[#D95D39]"
                        : "bg-surface-elevated hover:bg-surface border-border-subtle hover:border-accent/40 text-text-primary"
                    }`}
                    title="Toggle Document Structure Tree"
                  >
                    <Network size={13} className={isTreeOpen ? "text-[#D95D39]" : "text-accent"} />
                    <span>Structure Tree</span>
                  </button>
                )}
                {allowExport && messages.length > 0 && (
                  <ChatExportMenu
                    documentName={
                      isWebMode
                        ? activeWebConversation?.title || "Web Research"
                        : activeScopeLabel || selectedDocument?.name
                    }
                    messages={messages}
                    label="Export Full Chat"
                    align="right"
                    direction="down"
                  />
                )}
              </div>
            </div>
          )}

          {/* Origin PDF Back-Reference Banner Inside Branched Web Research Chats */}
          {isWebMode &&
            (activeWebConversation?.originConversationId ||
              activeWebConversation?.originDocumentName) && (
              <div className="px-4 py-2 border-b border-accent/20 bg-accent/5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0 text-xs text-text-secondary">
                  <FileText size={13} className="text-accent shrink-0" />
                  <span className="truncate">
                    Branched from PDF chat:{" "}
                    <strong className="font-semibold text-text-primary">
                      {activeWebConversation.originConversationTitle ||
                        activeWebConversation.title ||
                        "PDF Chat"}
                    </strong>
                    {activeWebConversation.originDocumentName
                      ? ` (${activeWebConversation.originDocumentName})`
                      : ""}
                  </span>
                </div>
                {activeWebConversation.originConversationId && (
                  <button
                    type="button"
                    onClick={() => backToOriginPdfChat(activeWebConversation)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-accent/30 bg-surface hover:bg-accent/10 text-accent px-2.5 py-1 text-xs font-medium transition-all cursor-pointer active:scale-[0.97] shrink-0"
                  >
                    <ChevronLeft size={13} className="shrink-0" />
                    <span>Back to PDF Chat</span>
                  </button>
                )}
              </div>
            )}

          {/* Message Feed Canvas */}
          <div
            ref={scrollRef}
            onScroll={handleFeedScroll}
            style={{ willChange: "scroll-position", contain: "layout paint" }}
            className={`flex-1 overscroll-contain no-scrollbar p-3 sm:p-4 md:p-5 flex flex-col ${
              isTutorialActive ? "overflow-hidden" : "overflow-y-auto"
            }`}
            data-lenis-prevent
          >
            <div
              data-tour-target={
                messages.length > 0 && selectedDocument?.isTutorialDummy
                  ? "tutorial-chat-stream"
                  : undefined
              }
              className="max-w-3xl mx-auto w-full px-1 sm:px-3 space-y-4 md:space-y-5 flex-1 flex flex-col"
            >
              {!isWebMode && !selectedDocument ? (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center max-w-sm mx-auto space-y-3 my-auto">
                  <div className="w-11 h-11 rounded-2xl bg-surface-elevated border border-border-subtle flex items-center justify-center text-text-muted">
                    <Compass size={20} />
                  </div>
                  <h3 className="text-sm font-bold text-text-primary">
                    Select a Document
                  </h3>
                  <p className="font-mono text-[10px] text-text-muted leading-relaxed">
                    Choose a PDF from your library or upload a new document to start asking questions.
                  </p>
                </div>
              ) : isLoadingSession ? (
                <ChatSessionSkeleton />
              ) : messages.length === 0 ? (
                <div className="max-w-2xl w-full mx-auto px-2 sm:px-4 flex flex-col items-center justify-center my-auto py-8">
                  {/* Centered AI Mode Heading & Subtitle */}
                  <div className="text-center space-y-1.5 mb-6">
                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
                      {isWebMode ? "Web Research" : "Ask Your Document"}
                    </h2>
                    <p className="text-xs sm:text-sm text-text-muted">
                      {isWebMode
                        ? "Ask any question for live, source-cited external web answers"
                        : "Ask detailed questions for grounded, page-verified responses"}
                    </p>
                  </div>

                  {/* Floating Glowing Input Card */}
                  {renderGlowingComposer(true)}

                  {/* Vertical Suggested Questions Directly Below Input (PDF Mode) */}
                  {!isWebMode && (
                    <div className="w-full max-w-xl mt-5 space-y-2.5">
                      {questions.slice(0, 4).map((q, idx) => {
                        const opacitySteps = [
                          "opacity-95",
                          "opacity-80",
                          "opacity-65",
                          "opacity-50",
                        ];
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSendPrompt(q)}
                            className={`w-full ${
                              opacitySteps[idx] || "opacity-65"
                            } hover:opacity-100 hover:text-accent transition-all text-left flex items-center gap-3 py-1.5 text-sm text-text-secondary cursor-pointer`}
                          >
                            <ArrowUpRight size={14} className="text-accent shrink-0" />
                            <span className="truncate">{q}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    msg={msg}
                    user={user}
                    documentName={
                      isWebMode
                        ? activeWebConversation?.title || "Web Research"
                        : activeScopeLabel || selectedDocument?.name
                    }
                    editingMessageId={editingMessageId}
                    editingText={editingText}
                    setEditingMessageId={setEditingMessageId}
                    setEditingText={setEditingText}
                    editMessagePrompt={editMessagePrompt}
                    onSelectCitation={handleSelectCitation}
                    onSelectCitationBadge={handleSelectCitationBadge}
                    onTypingComplete={markMessageDone}
                    onBranchToWebSearch={handleBranchToWebSearch}
                    onOpenLinkedWebConversation={openLinkedWebConversation}
                    onAuditAnswer={(content) =>
                      triggerClaimAudit({
                        text: content,
                        documentIds: activeScopeDocumentIds,
                        autoRun: true,
                      })
                    }
                    allowWebFallback={allowWebFallback}
                    allowExport={allowExport}
                    isProcessing={isProcessing}
                    isStreamingMessage={Boolean(
                      msg.isStreaming || streamingMessageId === msg.id
                    )}
                    isSpeaking={speakingMessageId === msg.id}
                    activeWordIndex={
                      speakingMessageId === msg.id ? activeWordIndex : -1
                    }
                    speechRenderNodes={
                      speakingMessageId === msg.id
                        ? speechRenderNodes
                        : EMPTY_ARRAY
                    }
                    onToggleSpeech={toggleMessageSpeech}
                  />
                ))
              )}
            </div>
          </div>

          {/* Floating "New Content Below" Scroll Pill */}
          <AnimatePresence>
            {showScrollBottomPill && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 pointer-events-auto"
              >
                <button
                  type="button"
                  onClick={scrollToBottom}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-elevated hover:bg-surface text-text-primary text-xs font-semibold shadow-lg transition-transform active:scale-95 cursor-pointer border border-border-subtle"
                >
                  <span>New content below</span>
                  <span className="text-accent font-bold">↓</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bottom Pinned Glowing Composer (Shown only when messages exist) */}
          {messages.length > 0 && (
            <div className="px-3 sm:px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 border-t border-border-subtle bg-canvas shrink-0">
              <div
                className={`${
                  isSplitPreviewActive ? "w-full" : "max-w-3xl mx-auto"
                } w-full min-w-0`}
              >
                {renderGlowingComposer(false)}
              </div>
            </div>
          )}
        </section>

        {/* ========================================================= */}
        {/* ZONE C: VS CODE 3-DOT GRIP SASH INSIDE 10PX GAP CHANNEL   */}
        {/* ========================================================= */}
        {isSplitPreviewActive && (
          <div
            onPointerDown={handleDividerPointerDown}
            onDoubleClick={handleResetSplit}
            className="hidden lg:flex w-2.5 shrink-0 cursor-col-resize relative items-center justify-center select-none group z-20"
            title="Drag to resize split (Double-click to reset 50/50)"
          >
            {/* 3-Dot Grip Pill Floating Inside Gap Channel */}
            <div className="w-full h-8 rounded-full flex flex-col items-center justify-center gap-[3px] group-hover:bg-accent-soft group-active:bg-accent-soft/80 transition-colors duration-150 py-1">
              <span className="w-[3px] h-[3px] rounded-full bg-text-muted/50 group-hover:bg-accent group-active:bg-accent transition-colors duration-150" />
              <span className="w-[3px] h-[3px] rounded-full bg-text-muted/50 group-hover:bg-accent group-active:bg-accent transition-colors duration-150" />
              <span className="w-[3px] h-[3px] rounded-full bg-text-muted/50 group-hover:bg-accent group-active:bg-accent transition-colors duration-150" />
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* ZONE D: INLINE PDF PREVIEW OR DOCUMENT STRUCTURE TREE     */}
        {/* ========================================================= */}
        {isPreviewOpen ? (
          isXlDesktop ? (
            <aside className="flex-1 min-w-0 w-full h-full min-h-0 flex flex-col rounded-2xl border border-border-subtle bg-surface shadow-xs overflow-hidden">
              <div className="h-full w-full flex flex-col min-h-0">
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <InlinePdfPreviewPane
                    citation={activeCitation || fallbackCitation}
                    allCitations={activeCitationList}
                    onSelectCitation={handleSelectCitation}
                    onClose={handleClosePreview}
                  />
                </div>
              </div>
            </aside>
          ) : (
            typeof document !== "undefined" &&
            createPortal(
              <aside className="fixed inset-0 z-[100] p-2 sm:p-4 bg-[#1C1917]/45 backdrop-blur-xs flex flex-col">
                <div className="h-full w-full max-w-4xl mx-auto rounded-2xl border border-border-subtle bg-surface shadow-2xl overflow-hidden flex flex-col min-h-0">
                  <div className="h-12 px-3.5 border-b border-border-subtle bg-surface-elevated/80 flex items-center justify-between shrink-0">
                    <button
                      type="button"
                      onClick={handleClosePreview}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-elevated border border-border-subtle text-xs font-semibold text-text-primary cursor-pointer active:scale-[0.98] transition-transform"
                    >
                      <ChevronLeft size={14} />
                      <span>Back to Chat</span>
                    </button>
                    <span className="text-xs font-mono text-text-muted truncate max-w-[55%]">
                      {(activeCitation || fallbackCitation)?.fileName || "PDF Citation Preview"}
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    <InlinePdfPreviewPane
                      citation={activeCitation || fallbackCitation}
                      allCitations={activeCitationList}
                      onSelectCitation={handleSelectCitation}
                      onClose={handleClosePreview}
                    />
                  </div>
                </div>
              </aside>,
              document.body
            )
          )
        ) : isTreeOpen && selectedDocument ? (
          isXlDesktop ? (
            <aside className="flex-1 min-w-0 w-full h-full min-h-0 flex flex-col rounded-2xl border border-[#E6E2DA] bg-[#FAF9F6] shadow-xs overflow-hidden">
              <div className="h-full w-full flex flex-col min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
                  <DocumentKnowledgeTree
                    documentId={selectedDocument?.id || selectedDocument?._id}
                    documentMeta={selectedDocument}
                    onAskAi={(query) => {
                      if (!query) return;
                      setIsTreeOpen(false);
                      handleSendPrompt(query);
                    }}
                    onJumpToPage={(pageNumber, nodeData) => {
                      const highlightSnippet =
                        nodeData?.highlightQuery ||
                        nodeData?.summary ||
                        nodeData?.title ||
                        "";
                      setIsTreeOpen(false);
                      handleSelectCitation({
                        documentId: selectedDocument?.id || selectedDocument?._id,
                        fileName: selectedDocument?.name,
                        pageNumber: pageNumber || 1,
                        pageCount:
                          selectedDocument?.pages || selectedDocument?.totalPageCount,
                        ...(highlightSnippet
                          ? {
                              text: highlightSnippet,
                              snippet: highlightSnippet,
                              highlightText: highlightSnippet,
                            }
                          : {}),
                      });
                    }}
                    onClose={() => setIsTreeOpen(false)}
                  />
                </div>
              </div>
            </aside>
          ) : (
            typeof document !== "undefined" &&
            createPortal(
              <aside className="fixed inset-0 z-[100] p-2 sm:p-4 bg-[#1C1917]/45 backdrop-blur-xs flex flex-col">
                <div className="h-full max-h-[92dvh] my-auto w-full max-w-4xl mx-auto rounded-2xl border border-[#E6E2DA] bg-[#FAF9F6] shadow-2xl overflow-hidden flex flex-col min-h-0">
                  <div className="h-12 px-3.5 border-b border-[#E6E2DA] bg-[#F5F2EB] flex items-center justify-between shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsTreeOpen(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#FAF9F6] border border-[#E6E2DA] text-xs font-semibold text-[#1C1917] cursor-pointer active:scale-[0.98] transition-transform"
                    >
                      <ChevronLeft size={14} />
                      <span>Back to Chat</span>
                    </button>
                    <span className="text-xs font-mono text-[#57534E] truncate max-w-[55%]">
                      Structure Tree
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
                    <DocumentKnowledgeTree
                      documentId={selectedDocument?.id || selectedDocument?._id}
                      documentMeta={selectedDocument}
                      onAskAi={(query) => {
                        if (!query) return;
                        setIsTreeOpen(false);
                        handleSendPrompt(query);
                      }}
                      onJumpToPage={(pageNumber, nodeData) => {
                        const highlightSnippet =
                          nodeData?.highlightQuery ||
                          nodeData?.summary ||
                          nodeData?.title ||
                          "";
                        setIsTreeOpen(false);
                        handleSelectCitation({
                          documentId: selectedDocument?.id || selectedDocument?._id,
                          fileName: selectedDocument?.name,
                          pageNumber: pageNumber || 1,
                          pageCount:
                            selectedDocument?.pages || selectedDocument?.totalPageCount,
                          ...(highlightSnippet
                            ? {
                                text: highlightSnippet,
                                snippet: highlightSnippet,
                                highlightText: highlightSnippet,
                              }
                            : {}),
                        });
                      }}
                      onClose={() => setIsTreeOpen(false)}
                    />
                  </div>
                </div>
              </aside>,
              document.body
            )
          )
        ) : null}
      </div>

      {/* Hidden File Ingest Input */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={handleFileUpload}
      />
    </motion.div>
  );
}

export default ChatView;
