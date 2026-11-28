"use client";

import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bot,
  User,
  ArrowUp,
  Folder,
  FileText,
  Upload,
  ChevronLeft,
  ChevronDown,
  Sparkles,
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
} from "lucide-react";
import { useChatStore, useDocumentStore, useUiStore, useAuth } from "@/store";
import { extractRawText } from "@/utils/textSanitizers";
import dynamic from "next/dynamic";

const InlinePdfPreviewPane = dynamic(
  () => import("@/components/dashboard/InlinePdfPreviewPane"),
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

// -------------------------------------------------------------
// DELIMITER NORMALIZER (LaTeX & Citation Pills)
// -------------------------------------------------------------
function normalizeMessageContent(text) {
  if (!text || typeof text !== "string") return "";

  // 1. Normalize block math \[ ... \] to $$ ... $$
  let processed = text.replace(/\\\[([\s\S]*?)\\\]/g, (match, formula) => `$$\n${formula.trim()}\n$$`);

  // 2. Normalize inline math \( ... \) to $ ... $
  processed = processed.replace(/\\\(([\s\S]*?)\\\)/g, (match, formula) => `$${formula.trim()}$`);

  // 3. Normalize CJK/Chinese citation brackets 【1】 to [$1](#citation-$1)
  processed = processed.replace(/【(\d+)】/g, "[$1](#citation-$1)");

  // 4. Normalize standalone numeric brackets [1] to [$1](#citation-$1)
  processed = processed.replace(/(?<!\[|!|#)\[(\d+)\](?!\(|\:)/g, "[$1](#citation-$1)");

  return processed;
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
                    {c.textSnippet ||
                      c.snippet ||
                      "Document passage extracted from source."}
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
// MESSAGE BUBBLE COMPONENT
// -------------------------------------------------------------
const MessageBubble = React.memo(
  ({
    msg,
    editingMessageId,
    editingText,
    setEditingMessageId,
    setEditingText,
    editMessagePrompt,
    onSelectCitation,
    onSelectCitationBadge,
    isStreamingMessage = false,
  }) => {
    const isUser = msg.role === "user";

    const normalizedContent = useMemo(() => {
      return normalizeMessageContent(msg.content);
    }, [msg.content]);

    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className={`flex gap-3 w-full ${isUser ? "flex-row-reverse" : "flex-row"}`}
      >
        {/* Avatar Shield */}
        <div
          className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border ${
            isUser
              ? "bg-slate-900 border-slate-800 text-white"
              : "bg-accent-soft border-accent/25 text-accent"
          }`}
        >
          {isUser ? <User size={13} /> : <Bot size={13} />}
        </div>

        {/* Message Content Container */}
        <div
          className={`flex flex-col gap-1 max-w-[92%] sm:max-w-[85%] ${
            isUser ? "items-end" : "items-start"
          }`}
        >
          {isUser && editingMessageId === msg.id ? (
            <div className="flex flex-col gap-2 w-full min-w-[280px]">
              <textarea
                value={editingText}
                onChange={(e) => setEditingText(e.target.value)}
                className="w-full text-xs p-3 bg-surface border border-border-subtle focus:border-accent rounded-xl focus:outline-none focus:ring-2 focus:ring-accent/10 font-medium text-text-primary resize-none"
                rows={3}
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingMessageId(null)}
                  className="px-2.5 py-1 text-[11px] font-semibold text-text-muted hover:text-text-primary rounded-lg hover:bg-surface-elevated transition-colors duration-150 cursor-pointer"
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
                  className="px-3 py-1 text-[11px] font-bold text-white bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] rounded-lg hover:opacity-95 transition-opacity cursor-pointer active:scale-[0.98]"
                >
                  Regenerate
                </button>
              </div>
            </div>
          ) : (
            <div className="relative group/msg">
              <div
                className={`p-4 sm:p-5 rounded-2xl relative ${
                  isUser
                    ? "bg-user-bubble text-text-primary rounded-tr-xs border border-border-subtle font-medium"
                    : "bg-assistant-bubble text-text-primary rounded-tl-xs border border-border-subtle"
                }`}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap select-text text-[15px] leading-[1.68]">
                    {msg.content}
                  </p>
                ) : (
                  <div className="prose prose-sm max-w-none text-text-primary select-text space-y-3.5">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm, remarkMath]}
                      rehypePlugins={
                        isStreamingMessage
                          ? [rehypeKatex]
                          : [rehypeKatex, rehypeHighlight]
                      }
                      components={{
                        code: CustomCodeBlock,
                        a: ({ node, href, children, ...props }) => {
                          if (href && href.startsWith("#citation-")) {
                            const citNum = parseInt(href.replace("#citation-", ""), 10);
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onSelectCitationBadge &&
                                    onSelectCitationBadge(citNum, msg);
                                }}
                                className="inline-flex items-center justify-center px-1.5 py-0.2 mx-0.5 text-[10px] font-mono font-bold rounded-md ios-glass-pill transition-all duration-150 active:scale-95 cursor-pointer align-baseline select-none shadow-2xs group/pill"
                                title={`Inspect citation [${citNum}]`}
                              >
                                <span className="group-hover/pill:underline">[{citNum}]</span>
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
                        h1: ({ node, ...props }) => (
                          <h1 className="text-xl font-bold tracking-tight text-text-primary mt-5 mb-2" {...props} />
                        ),
                        h2: ({ node, ...props }) => (
                          <h2 className="text-lg font-bold tracking-tight text-text-primary mt-4 mb-2" {...props} />
                        ),
                        h3: ({ node, ...props }) => (
                          <h3 className="text-base font-bold tracking-tight text-text-primary mt-3 mb-1.5" {...props} />
                        ),
                        p: ({ node, ...props }) => (
                          <p
                            className="text-[15px] leading-[1.68] font-normal mb-3.5 last:mb-0 text-text-primary"
                            {...props}
                          />
                        ),
                        ul: ({ node, ...props }) => (
                          <ul
                            className="list-disc pl-5 mb-3.5 space-y-1.5 text-[15px] leading-[1.68] text-text-primary"
                            {...props}
                          />
                        ),
                        ol: ({ node, ...props }) => (
                          <ol
                            className="list-decimal pl-5 mb-3.5 space-y-1.5 text-[15px] leading-[1.68] text-text-primary"
                            {...props}
                          />
                        ),
                        li: ({ node, ...props }) => (
                          <li className="leading-[1.68]" {...props} />
                        ),
                        strong: ({ node, ...props }) => (
                          <strong className="font-bold text-text-primary" {...props} />
                        ),
                        table: ({ node, ...props }) => (
                          <div className="overflow-x-auto rounded-xl border border-border-subtle my-3.5">
                            <table className="min-w-full text-xs text-text-primary divide-y divide-border-subtle" {...props} />
                          </div>
                        ),
                        th: ({ node, ...props }) => (
                          <th className="px-3 py-2 text-left font-bold bg-surface-elevated text-text-primary" {...props} />
                        ),
                        td: ({ node, ...props }) => (
                          <td className="px-3 py-2 border-t border-border-subtle text-text-secondary" {...props} />
                        ),
                        blockquote: ({ node, ...props }) => (
                          <blockquote className="border-l-3 border-accent pl-3 italic text-text-muted my-3 text-[14px]" {...props} />
                        ),
                      }}
                    >
                      {normalizedContent}
                    </ReactMarkdown>

                    {msg.citations && msg.citations.length > 0 && (
                      <CustomCitationsAccordion
                        citations={msg.citations}
                        onSelectCitation={onSelectCitation}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Edit Trigger for User Messages */}
              {isUser && !editingMessageId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMessageId(msg.id);
                    setEditingText(msg.content);
                  }}
                  className="opacity-0 group-hover/msg:opacity-100 transition-opacity duration-150 absolute -left-7 top-2 text-text-muted hover:text-accent p-1 hover:bg-surface-elevated rounded-md cursor-pointer"
                  title="Edit prompt"
                >
                  <Edit3 size={12} />
                </button>
              )}
            </div>
          )}

          {/* Time & Edited Badges */}
          <div className="flex items-center gap-1.5 px-1">
            <span className="font-mono text-[9px] text-text-muted">
              {msg.createdAt
                ? new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Just now"}
            </span>
            {msg.isEdited && (
              <span className="font-mono text-[8px] font-semibold text-accent uppercase">
                • Edited
              </span>
            )}
          </div>
        </div>
      </motion.div>
    );
  },
  (prev, next) => {
    return (
      prev.msg.content === next.msg.content &&
      prev.msg.isEdited === next.msg.isEdited &&
      prev.editingMessageId === next.editingMessageId &&
      prev.isStreamingMessage === next.isStreamingMessage &&
      (prev.msg.citations?.length || 0) === (next.msg.citations?.length || 0)
    );
  }
);

MessageBubble.displayName = "MessageBubble";

const EMPTY_ARRAY = [];

// -------------------------------------------------------------
// MAIN CHAT VIEW (VS CODE FLOATING BENTO ARCHITECTURE)
// -------------------------------------------------------------
export function ChatView() {
  const selectedDocument = useDocumentStore((state) => state.selectedDocument);
  const setSelectedDocument = useDocumentStore((state) => state.setSelectedDocument);
  const handleFileUpload = useDocumentStore((state) => state.handleFileUpload);
  const rawDocuments = useDocumentStore((state) => state.documents);
  const documents = rawDocuments || EMPTY_ARRAY;
  const selectDocument = useDocumentStore((state) => state.selectDocument);

  const rawMessages = useChatStore((state) => state.messages);
  const messages = rawMessages || EMPTY_ARRAY;
  const sendMessage = useChatStore((state) => state.sendMessage);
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
  const conversations = useChatStore((state) => state.conversations) || [];
  const pendingPrompt = useChatStore((state) => state.pendingPrompt);
  const setPendingPrompt = useChatStore((state) => state.setPendingPrompt);

  const quota = useAuth((state) => state.quota);
  const setActiveSection = useUiStore((state) => state.setActiveSection);

  const tokensUsed = quota?.tokens?.used ?? 42500;
  const tokensLimit = quota?.tokens?.limit ?? 100000;
  const tokenPercent =
    quota?.tokens?.percent ??
    Math.round((tokensUsed / (tokensLimit || 1)) * 100);
  const isLimitReached = tokenPercent >= 100;
  const isNearLimit = tokenPercent >= 80 && tokenPercent < 100;

  const formatCompact = useCallback((num) => {
    if (num === null || num === undefined) return "0";
    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    })
      .format(num)
      .toLowerCase();
  }, []);

  const [inputValue, setInputValue] = useState("");
  const [mobileSubView, setMobileSubView] = useState("chat");
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [isLoadingSessionsList, setIsLoadingSessionsList] = useState(false);
  const [showScrollBottomPill, setShowScrollBottomPill] = useState(false);

  // Split-pane & Citation preview states
  const [activeCitation, setActiveCitation] = useState(null);
  const [activeCitationList, setActiveCitationList] = useState([]);
  const [splitRatio, setSplitRatio] = useState(50); // Initial 50%
  const [isLeftOverlayOpen, setIsLeftOverlayOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const splitContainerRef = useRef(null);
  const isDraggingRef = useRef(false);
  const scrollRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const uploadInputRef = useRef(null);
  const textareaRef = useRef(null);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const lastLoadedDocId = useRef(null);

  // Responsive desktop detection (>= 1024px)
  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const syncViewport = () => setIsDesktop(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

  // Citation selection handler
  const handleSelectCitation = useCallback((citation, list = []) => {
    if (!citation) return;
    setActiveCitation(citation);
    if (list && list.length > 0) {
      setActiveCitationList(list);
    }
  }, []);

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
    setActiveCitation(null);
    setIsLeftOverlayOpen(false);
  }, []);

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
    if (scrollRef.current && isNearBottomRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: isProcessing || isStreaming ? "auto" : "smooth",
      });
    }
  }, [messages, isProcessing, isStreaming]);

  // Sync threads on document change
  useEffect(() => {
    let isMounted = true;
    const loadSessions = async () => {
      if (selectedDocument) {
        const docId = selectedDocument.id || selectedDocument._id;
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
      } else {
        lastLoadedDocId.current = null;
      }
    };

    loadSessions();
    return () => {
      isMounted = false;
    };
  }, [selectedDocument, loadUserChatThreads]);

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

  const handleSend = useCallback(() => {
    if (
      !inputValue.trim() ||
      isProcessing ||
      selectedDocument?.status !== "ready"
    )
      return;
    sendMessage(inputValue.trim());
    setInputValue("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }, [inputValue, isProcessing, selectedDocument, sendMessage]);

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

  // Common Sidebar Content Component (Curved Bento Style)
  const renderSidebarContent = () => (
    <div className="flex flex-col h-full min-h-0 bg-surface">
      {/* Header */}
      <div className="p-3.5 border-b border-border-subtle shrink-0">
        <AnimatePresence mode="wait">
          {!selectedDocument ? (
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
              <div className="p-2.5 bg-surface-elevated border border-border-subtle rounded-xl flex items-center justify-between gap-2.5">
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
                        Ready
                      </span>
                    </div>
                  </div>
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
        {!selectedDocument ? (
          documents.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <Folder size={22} className="mx-auto text-text-muted" />
              <p className="text-xs font-bold text-text-primary">
                No Documents Found
              </p>
              <p className="font-mono text-[9px] text-text-muted">
                Upload a PDF in Documents view to initialize chat.
              </p>
            </div>
          ) : (
            documents.map((doc) => (
              <button
                type="button"
                key={doc.id || doc._id}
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
                  className="w-full text-left p-2.5 pr-8 flex flex-col gap-0.5 cursor-pointer active:scale-[0.98]"
                >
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
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteChatSession(threadId);
                  }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-accent rounded-md hover:bg-accent-soft cursor-pointer active:scale-[0.98]"
                  title="Delete Thread"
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

  const isSplitPreviewActive = Boolean(activeCitation && isDesktop);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="flex h-full min-h-0 w-full overflow-hidden select-none relative gap-2.5"
    >
      {/* ========================================================= */}
      {/* ZONE A: LEFT PDFS & CONVERSATIONS PANEL (BENTO CARD)      */}
      {/* ========================================================= */}
      {/* 1. Normal Docked Mode (when preview is closed) */}
      {!isSplitPreviewActive && (
        <aside
          className={`w-full lg:w-72 xl:w-80 h-full rounded-xl border border-border-subtle bg-surface shadow-sm overflow-hidden flex flex-col shrink-0 transition-[transform,opacity,colors] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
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
        <aside className="w-12 h-full rounded-xl border border-border-subtle bg-surface shadow-sm overflow-hidden flex flex-col items-center py-3 shrink-0 z-20 justify-between transition-[transform,opacity,colors] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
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
          className={`rounded-xl border border-border-subtle bg-surface shadow-sm overflow-hidden flex flex-col h-full min-h-0 relative ${
            isDragging
              ? "transition-none"
              : "transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          } ${
            selectedDocument && mobileSubView === "files"
              ? "hidden lg:flex"
              : "flex"
          } ${
            !isDesktop && activeCitation ? "hidden" : "flex"
          }`}
        >
          {/* Mobile Viewport Header */}
          {selectedDocument && (
            <div className="lg:hidden flex items-center justify-between px-3 py-2 border-b border-border-subtle bg-surface/95 shrink-0">
              <button
                type="button"
                onClick={() => setMobileSubView("files")}
                className="flex items-center gap-1 font-mono text-[10px] font-bold text-text-secondary"
              >
                <ChevronLeft size={14} />
                <span>VAULT_INDEX</span>
              </button>
              <span className="text-xs font-bold text-text-primary truncate max-w-[180px]">
                {selectedDocument.name}
              </span>
            </div>
          )}

          {/* Message Feed Canvas */}
          <div
            ref={scrollRef}
            onScroll={handleFeedScroll}
            style={{ willChange: "scroll-position", contain: "layout paint" }}
            className="flex-1 overflow-y-auto overscroll-contain no-scrollbar p-3 sm:p-4 md:p-5"
            data-lenis-prevent
          >
            <div className="max-w-3xl mx-auto w-full px-1 sm:px-3 space-y-4 md:space-y-5">
              {!selectedDocument ? (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center max-w-sm mx-auto space-y-3">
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
                <div className="h-full flex flex-col justify-center max-w-lg mx-auto py-8 space-y-4">
                  <div className="space-y-1 text-center">
                    <h3 className="text-base font-extrabold tracking-tight text-text-primary">
                      Ready to synthesize{" "}
                      <span className="text-accent">{selectedDocument.name}</span>
                    </h3>
                    <p className="font-mono text-[10px] text-text-muted">
                      Document passages indexed. Select a prompt starter below.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                    {sampleQuestions.map((q, i) => (
                      <button
                        type="button"
                        key={i}
                        onClick={() => sendMessage(q)}
                        className="p-3 bg-surface hover:bg-surface-elevated border border-border-subtle hover:border-accent/40 rounded-xl text-left text-xs font-semibold text-text-secondary hover:text-text-primary transition-all duration-150 cursor-pointer active:scale-[0.98]"
                      >
                        &ldquo;{q}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    msg={msg}
                    editingMessageId={editingMessageId}
                    editingText={editingText}
                    setEditingMessageId={setEditingMessageId}
                    setEditingText={setEditingText}
                    editMessagePrompt={editMessagePrompt}
                    onSelectCitation={handleSelectCitation}
                    onSelectCitationBadge={handleSelectCitationBadge}
                    isStreamingMessage={Boolean(
                      msg.isStreaming || streamingMessageId === msg.id
                    )}
                  />
                ))
              )}

              {/* Inference Processing Indicator */}
              {isProcessing && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex gap-2.5 items-center text-text-muted text-xs font-medium pl-1"
                >
                  <div className="w-6 h-6 rounded-lg bg-citation-bg border border-citation-border text-citation-accent flex items-center justify-center shrink-0">
                    <Sparkles size={12} className="animate-pulse" />
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-text-muted">
                    <span>
                      {isStreaming
                        ? "Writing answer..."
                        : "Finding relevant passages in your document..."}
                    </span>
                    <span className="flex gap-1 ml-1">
                      <span className="w-1 h-1 bg-accent rounded-full animate-bounce [animation-delay:-0.3s]" />
                      <span className="w-1 h-1 bg-accent rounded-full animate-bounce [animation-delay:-0.15s]" />
                      <span className="w-1 h-1 bg-accent rounded-full animate-bounce" />
                    </span>
                  </div>
                </motion.div>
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

          {/* Prompt Command Composer */}
          <div className="p-3 sm:p-4 border-t border-border-subtle bg-surface/90 shrink-0">
            <div className="max-w-3xl mx-auto w-full px-1 sm:px-3 flex flex-col gap-1.5">
              <div className="relative flex items-center bg-surface-elevated border border-border-subtle rounded-2xl focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15 transition-all duration-150 p-1.5">
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                  }}
                  onKeyDown={handleKeyDown}
                  disabled={!selectedDocument || isProcessing}
                  placeholder={
                    selectedDocument
                      ? "Ask questions, verify formulas, or synthesize chapters..."
                      : "Select a document in the vault to begin..."
                  }
                  rows={1}
                  className="w-full bg-transparent px-3 py-1.5 text-xs sm:text-[13px] font-medium text-text-primary placeholder:text-text-muted focus:outline-none resize-none max-h-32 disabled:opacity-50"
                />

                <div className="flex items-center gap-1 shrink-0 pr-1">
                  {isProcessing ? (
                    <button
                      type="button"
                      onClick={cancelGeneration}
                      className="p-2 bg-accent-soft hover:bg-accent-soft/80 text-accent rounded-xl transition-colors duration-150 cursor-pointer active:scale-[0.98]"
                      title="Cancel Generation"
                      aria-label="Stop generating response"
                    >
                      <StopCircle size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={
                        !inputValue.trim() ||
                        !selectedDocument ||
                        selectedDocument.status !== "ready"
                      }
                      className="p-2 bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] hover:opacity-95 text-white rounded-xl disabled:opacity-30 disabled:pointer-events-none transition-all duration-150 cursor-pointer active:scale-[0.98]"
                      title="Send Prompt"
                      aria-label="Send message"
                    >
                      <ArrowUp size={15} />
                    </button>
                  )}
                </div>
              </div>

              {/* Composer Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[9px] text-text-muted px-2">
                <div className="flex items-center gap-1">
                  <span>Press</span>
                  <kbd className="px-1 py-0.2 bg-surface border border-border-subtle rounded text-text-secondary">
                    ↵ Enter
                  </kbd>
                  <span>to send</span>
                </div>

                <div className="flex items-center gap-3">
                  {/* Real-time Token Meter Pill */}
                  {isLimitReached ? (
                    <button
                      type="button"
                      onClick={() => setActiveSection("settings")}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-500 font-mono text-[11px] font-semibold hover:bg-rose-500/15 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                      <span>Limit reached — add a custom API key in Settings →</span>
                    </button>
                  ) : (
                    <div
                      className={`inline-flex items-center gap-2 px-2 py-0.5 rounded-full border font-mono text-[11px] tabular-nums transition-colors ${
                        isNearLimit
                          ? "text-amber-500 bg-amber-500/10 border-amber-500/20"
                          : "text-text-muted bg-surface/60 border-border-subtle"
                      }`}
                      title={`${tokensUsed.toLocaleString()} / ${tokensLimit.toLocaleString()} monthly AI tokens used (${tokenPercent}%)`}
                    >
                      <div className="w-8 h-1.5 rounded-full bg-border-subtle/80 overflow-hidden shrink-0">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isNearLimit ? "bg-amber-500" : "bg-accent"
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(0, tokenPercent))}%`,
                          }}
                        />
                      </div>
                      <span>
                        {formatCompact(tokensUsed)} / {formatCompact(tokensLimit)} tokens
                      </span>
                    </div>
                  )}

                  <span>RAG Engine: 512-dim Grounded</span>
                </div>
              </div>
            </div>
          </div>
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
        {/* ZONE D: INLINE CITATION PDF PREVIEW PANE (BENTO CARD)     */}
        {/* ========================================================= */}
        <AnimatePresence>
          {activeCitation && (
            <motion.aside
              initial={{ x: 28, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 28, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              style={{
                width: isDesktop ? `calc(${100 - splitRatio}% - 5px)` : "100%",
              }}
              className={`h-full min-h-0 flex flex-col shrink-0 overflow-hidden ${
                isDragging
                  ? "transition-none"
                  : "transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              } ${!isDesktop ? "w-full" : ""}`}
            >
              <InlinePdfPreviewPane
                citation={activeCitation}
                allCitations={activeCitationList}
                onSelectCitation={(cit) => setActiveCitation(cit)}
                onClose={handleClosePreview}
                isExpanded={splitRatio <= 35}
                onToggleExpand={handleToggleExpandPreview}
                isMobile={!isDesktop}
                isDragging={isDragging}
              />
            </motion.aside>
          )}
        </AnimatePresence>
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
