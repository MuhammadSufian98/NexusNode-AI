"use client";

import React, { useState, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileText,
  Plus,
  Search,
  Trash2,
  MessageSquare,
  Calendar,
  Layers,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileCheck,
  Eye,
  UploadCloud,
  Loader2,
  X,
  Network,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useDocumentStore, useUiStore, useChatStore, useAuth } from "@/store";
import { formatDate } from "@/utils/formatters";
import dynamic from "next/dynamic";

const PdfViewer = dynamic(() => import("@/components/PdfViewer"), {
  ssr: false,
});

const DocumentKnowledgeTree = dynamic(
  () => import("@/components/tree/DocumentKnowledgeTree"),
  { ssr: false }
);

const containerVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { staggerChildren: 0.02, delayChildren: 0.01 },
  },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

const itemVariants = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.18, ease: "easeOut" },
  },
};

const DocumentCard = React.memo(function DocumentCard({
  doc,
  onOpenPdf,
  onOpenTree,
  onSelectDoc,
  onDeleteDoc,
  onExpandTier,
}) {
  const [isExpanding, setIsExpanding] = useState(false);
  const docId = doc.id || doc._id;
  const isReady = doc.status === "ready";
  const isFailed = doc.status === "failed" || doc.status === "error";
  const isUploadingDoc = doc.status === "uploading";
  const isProcessing =
    doc.status === "processing" ||
    doc.status === "pending" ||
    doc.status === "chunking";
  const embeddedChunks = Number(doc.embeddedChunks) || 0;
  const totalChunks = Number(doc.totalChunks) || 0;
  const rawPct =
    totalChunks > 0
      ? Math.round((embeddedChunks / totalChunks) * 100)
      : Number(doc.indexingProgress) || 0;
  const pct = Math.min(100, Math.max(0, rawPct));
  const isPartialTier =
    isReady &&
    doc.vectorTier &&
    doc.vectorTier !== "100%" &&
    doc.vectorTier !== "complete";

  const handleExpandTier = async (e) => {
    e.stopPropagation();
    if (isExpanding || !onExpandTier || !docId) return;
    setIsExpanding(true);
    try {
      await onExpandTier(docId);
    } finally {
      setIsExpanding(false);
    }
  };

  return (
    <motion.div
      variants={itemVariants}
      data-tour-target={doc.isTutorialDummy ? "tutorial-dummy-doc" : undefined}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isReady && docId) {
          onOpenPdf(doc);
        }
      }}
      className={`border rounded-xl p-3.5 flex flex-col justify-between transition-colors group relative min-h-[178px] shadow-xs ${
        !isReady ? "opacity-65 pointer-events-none cursor-not-allowed" : "cursor-pointer"
      } ${
        isFailed
          ? "border-rose-500/30 bg-rose-500/10"
          : "border-border-subtle bg-surface hover:bg-surface-elevated/40 hover:border-border-subtle"
      }`}
    >
      <div>
        {/* Top Row: Icon + Status */}
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 ${
                isFailed
                  ? "bg-rose-500/20 border-rose-500/30 text-rose-500"
                  : "bg-surface-elevated border-border-subtle text-text-primary group-hover:text-accent group-hover:border-accent/30 transition-colors"
              }`}
            >
              <FileText size={16} />
            </div>
          </div>

          {/* Status Badges */}
          <div>
            {isPartialTier && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-500">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                <span className="font-mono text-[9px] font-bold uppercase">
                  {doc.vectorTier} Indexed
                </span>
              </div>
            )}
            {!isPartialTier && isReady && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-500">
                <CheckCircle2 size={10} />
                <span className="font-mono text-[9px] font-bold uppercase">
                  Ready
                </span>
              </div>
            )}
            {isUploadingDoc && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-accent-soft border border-accent/30 text-accent">
                <Loader2 size={10} className="animate-spin" />
                <span className="font-mono text-[9px] font-bold uppercase tabular-nums">
                  Uploading {doc.uploadProgress || 0}%...
                </span>
              </div>
            )}
            {isProcessing && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-500">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                <span className="font-mono text-[9px] font-bold tabular-nums truncate max-w-[160px]">
                  Embedding {embeddedChunks} / {totalChunks > 0 ? totalChunks : "?"} chunks ({pct}%)
                </span>
              </div>
            )}
            {isFailed && (
              <div
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-rose-500"
                title={doc.errorMessage || "Upload or indexing failed"}
              >
                <AlertTriangle size={10} />
                <span className="font-mono text-[9px] font-bold uppercase">
                  Error
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Document Title */}
        <h3
          className="font-bold text-xs text-text-primary truncate leading-snug group-hover:text-accent transition-colors"
          title={doc.name || doc.title}
        >
          {doc.name || doc.title || "Document.pdf"}
        </h3>

        {/* Specs / Metadata */}
        <div className="flex items-center gap-2 mt-1.5 font-mono text-[9px] text-text-muted">
          <div className="flex items-center gap-1">
            <FileCheck size={11} />
            <span>{doc.pages || doc.totalPageCount || 1} pgs</span>
          </div>
          <span>•</span>
          <div className="flex items-center gap-1">
            <Clock size={11} />
            <span>{doc.size || "Unknown"}</span>
          </div>
        </div>

        {isFailed && doc.errorMessage && (
          <p className="mt-1.5 text-[10px] text-rose-500 font-medium line-clamp-2 leading-snug">
            {doc.errorMessage}
          </p>
        )}

        {/* Tier Expansion Strip for large PDFs */}
        {isPartialTier && (
          <div className="mt-2.5 flex items-center justify-between gap-2 p-2 bg-surface-elevated border border-border-subtle rounded-xl">
            <div className="flex items-center gap-1 text-text-secondary font-mono text-[9px] font-semibold truncate">
              <span>
                Indexed {doc.vectorTier} • p.1–{doc.indexedPageCount || 0} of{" "}
                {doc.totalPageCount || doc.pages || 1}
              </span>
            </div>
            <button
              type="button"
              onClick={handleExpandTier}
              disabled={isExpanding}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border border-accent/50 text-accent hover:bg-accent hover:text-accent-fg disabled:opacity-50 cursor-pointer active:scale-95 transition-all shrink-0"
              title="Index next 25% of pages into vector memory"
            >
              {isExpanding ? (
                <>
                  <Loader2 size={10} className="animate-spin" />
                  <span>Indexing next 25%...</span>
                </>
              ) : (
                <>
                  <Plus size={10} />
                  <span>Index +25%</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Bottom Action Footer */}
      <div className="mt-3 pt-2.5 border-t border-border-subtle flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 text-text-muted font-mono text-[9px]">
          <Calendar size={11} />
          <span>{formatDate(doc.uploadedAt)}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!isReady) return;
              onOpenPdf(doc);
            }}
            disabled={!isReady}
            className="p-1 text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-md transition-colors cursor-pointer disabled:opacity-30 active:scale-95"
            title="Preview PDF"
          >
            <Eye size={13} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!isReady) return;
              onOpenTree(doc);
            }}
            disabled={!isReady}
            title={
              isReady
                ? "Open Semantic Knowledge Tree"
                : "Available once indexing finishes"
            }
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors border ${
              isReady
                ? "bg-accent-soft text-accent border-accent/25 hover:bg-accent/20 cursor-pointer active:scale-[0.98]"
                : "bg-surface-elevated text-text-muted border-border-subtle opacity-50 pointer-events-auto cursor-not-allowed"
            }`}
          >
            <Network size={11} />
            <span>Tree</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!isReady) return;
              onSelectDoc(doc);
            }}
            disabled={!isReady}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors bg-surface-elevated text-text-primary hover:bg-surface border border-border-subtle disabled:opacity-40 disabled:pointer-events-none cursor-pointer active:scale-[0.98]"
          >
            <MessageSquare size={11} />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteDoc(docId);
            }}
            className={`p-1 text-text-muted hover:text-accent rounded-md hover:bg-accent-soft transition-colors cursor-pointer active:scale-[0.98] ${
              isFailed ? "pointer-events-auto" : ""
            }`}
            title="Delete Document"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </motion.div>
  );
});

const EMPTY_ARRAY = [];

export function DocumentsView() {
  const rawDocuments = useDocumentStore((state) => state.documents);
  const documents = rawDocuments || EMPTY_ARRAY;
  const uploadDocuments = useDocumentStore((state) => state.uploadDocuments);
  const deleteDocAction = useDocumentStore((state) => state.handleDeleteDoc);
  const expandVectorTier = useDocumentStore((state) => state.expandVectorTier);
  const selectDocument = useDocumentStore((state) => state.selectDocument);
  const isUploading = useDocumentStore((state) => state.isUploading);
  const uploadProgress = useDocumentStore((state) => state.uploadProgress);

  const setActiveSection = useUiStore((state) => state.setActiveSection);
  const openCitationPreview = useUiStore((state) => state.openCitationPreview);
  const setPendingPrompt = useChatStore((state) => state.setPendingPrompt);
  const user = useAuth((state) => state.user);

  const maxDocuments = user?.limits?.maxDocuments;
  const maxDocumentSizeMb = user?.limits?.maxDocumentSizeMb ?? 10;
  const maxPdfBytes = maxDocumentSizeMb * 1024 * 1024;
  const isDocLimitReached =
    typeof maxDocuments === "number" &&
    maxDocuments > 0 &&
    documents.length >= maxDocuments;

  const [searchQuery, setSearchQuery] = useState("");
  const [activeDoc, setActiveDoc] = useState(null);
  const [treeDoc, setTreeDoc] = useState(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [dragCounter, setDragCounter] = useState(0);
  const fileInputRef = useRef(null);

  const verifyPdfMagicBytes = async (file) => {
    try {
      const slice = file.slice(0, 5);
      const buffer = await slice.arrayBuffer();
      const header = new TextDecoder("ascii").decode(buffer);
      return header.startsWith("%PDF-");
    } catch {
      return false;
    }
  };

  const validateAndQueueFiles = useCallback(
    async (files) => {
      if (isDocLimitReached) {
        toast.error(`Document limit reached (${documents.length}/${maxDocuments}).`);
        return;
      }
      const remainingSlots =
        typeof maxDocuments === "number" && maxDocuments > 0
          ? Math.max(0, maxDocuments - documents.length)
          : Infinity;

      const validFiles = [];

      for (const file of files) {
        if (!file) continue;

        if (validFiles.length >= remainingSlots) {
          toast.error(`Document limit reached (${maxDocuments} max).`);
          break;
        }

        if (file.size === 0) {
          toast.error(`"${file.name || "File"}" is empty (0 bytes) and cannot be ingested.`);
          continue;
        }

        const isPdf =
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf");

        if (!isPdf) {
          toast.error(`"${file.name}": Invalid file format. Please upload a PDF document.`);
          continue;
        }

        if (file.size > maxPdfBytes) {
          toast.error(`"${file.name}" exceeds maximum allowed size (${maxDocumentSizeMb}MB).`);
          continue;
        }

        const isValidMagic = await verifyPdfMagicBytes(file);
        if (!isValidMagic) {
          toast.error(`"${file.name}" is not a valid PDF document (corrupt or disguised header).`);
          continue;
        }

        validFiles.push(file);
      }

      if (validFiles.length > 0) {
        await uploadDocuments(validFiles);
      }
    },
    [uploadDocuments, isDocLimitReached, documents.length, maxDocuments, maxPdfBytes, maxDocumentSizeMb]
  );

  const handleFileInputChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length > 0) {
      await validateAndQueueFiles(files);
    }
  };

  const handleOpenViewer = useCallback((doc) => {
    if (!doc) return;
    setActiveDoc(doc);
  }, []);

  const handleCloseViewer = useCallback(() => {
    setActiveDoc(null);
  }, []);

  const filteredDocs = useMemo(() => {
    return documents.filter((doc) =>
      (doc.name || doc.title || "")
        .toLowerCase()
        .includes(searchQuery.toLowerCase())
    );
  }, [documents, searchQuery]);

  // Drag-and-drop detection with counter
  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter((prev) => {
      const next = prev + 1;
      if (next === 1) setIsDraggingOver(true);
      return next;
    });
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter((prev) => {
      const next = prev - 1;
      if (next <= 0) {
        setIsDraggingOver(false);
        return 0;
      }
      return next;
    });
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragCounter(0);
    setIsDraggingOver(false);

    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      await validateAndQueueFiles(files);
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="w-full h-full min-h-0 flex flex-col max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-6 select-none relative overflow-hidden"
    >
      {/* HIDDEN FILE INPUT */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="application/pdf"
        className="hidden"
        onChange={handleFileInputChange}
      />

      {/* TOP HEADER CONTROLS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 pb-3 border-b border-border-subtle mb-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-surface-elevated border border-border-subtle flex items-center justify-center text-text-primary shrink-0">
            <Layers size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight">
                Document Library
              </h2>
              <span
                className={`font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                  isDocLimitReached
                    ? "text-rose-500 bg-rose-500/10 border-rose-500/30"
                    : "text-text-secondary bg-surface-elevated border-border-subtle"
                }`}
              >
                {typeof maxDocuments === "number" && maxDocuments > 0
                  ? `${documents.length} / ${maxDocuments} PDFs`
                  : `${filteredDocs.length} Total`}
              </span>
              <span className="hidden sm:inline font-mono text-[9px] text-text-muted">
                Max {maxDocumentSizeMb}MB/PDF
              </span>
            </div>
            <p className="font-mono text-[10px] text-text-muted">
              Your uploaded PDFs ready for high-accuracy questions and instant answers
            </p>
          </div>
        </div>

        {/* Search Bar & Upload Button */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
              size={13}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by document name..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-surface border border-border-subtle rounded-xl outline-none focus:border-accent font-medium text-text-primary placeholder:text-text-muted shadow-2xs"
            />
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-xs font-bold shadow-xs active:scale-[0.98] transition-transform duration-100 ease-out cursor-pointer shrink-0"
          >
            <Plus size={14} />
            <span className="hidden sm:inline">Upload PDF</span>
            <span className="sm:hidden">Upload</span>
          </button>
        </div>
      </div>

      {/* STAGE CONTAINER WITH DRAG AND DROP */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar relative rounded-2xl"
      >
        {/* DRAG-AND-DROP OVERLAY BACKDROP */}
        <AnimatePresence>
          {isDraggingOver && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 bg-surface/90 border-2 border-dashed border-citation-accent rounded-2xl flex flex-col items-center justify-center gap-2 backdrop-blur-xs"
            >
              <div className="w-12 h-12 rounded-2xl bg-surface border border-border-subtle shadow-md flex items-center justify-center text-citation-accent">
                <UploadCloud size={24} />
              </div>
              <p className="text-sm font-bold text-text-primary">
                Drop your PDF document here
              </p>
              <p className="text-xs text-text-muted font-medium">
                Maximum file size: {maxDocumentSizeMb}MB (PDF only)
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* DOCUMENT CARDS GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {/* UPLOAD CARD TRIGGER */}
          <motion.div
            variants={itemVariants}
            onClick={() => fileInputRef.current?.click()}
            className="border border-dashed border-border-subtle hover:border-citation-accent bg-surface hover:bg-surface-elevated rounded-2xl p-4 flex flex-col items-center justify-center text-center gap-2 cursor-pointer transition-colors min-h-[178px] group"
          >
            <div className="w-10 h-10 rounded-xl bg-surface-elevated group-hover:bg-citation-bg text-text-muted group-hover:text-citation-accent flex items-center justify-center transition-colors">
              <Plus size={20} />
            </div>
            <div>
              <p className="text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
                Upload New PDF
              </p>
              <p className="text-[10px] text-text-muted mt-0.5">
                Drag and drop or click to browse
              </p>
            </div>
          </motion.div>

          {/* DOCUMENT CARDS */}
          <AnimatePresence>
            {filteredDocs.map((doc) => {
              const docId = doc.id || doc._id;

              return (
                <DocumentCard
                  key={docId}
                  doc={doc}
                  onOpenPdf={handleOpenViewer}
                  onOpenTree={(d) => setTreeDoc(d)}
                  onSelectDoc={(d) => {
                    selectDocument(d);
                    setActiveSection("chat");
                  }}
                  onDeleteDoc={deleteDocAction}
                  onExpandTier={expandVectorTier}
                />
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {/* PDF VIEWER MODAL (Outside animated list) */}
      <PdfViewer doc={activeDoc} onClose={handleCloseViewer} />

      {/* PER-DOCUMENT KNOWLEDGE TREE MODAL */}
      {treeDoc &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Knowledge Tree for ${treeDoc.name || treeDoc.title || "Document"}`}
            className="fixed inset-0 z-[100] p-2 sm:p-5 bg-[#1C1917]/45 backdrop-blur-xs flex items-center justify-center"
            onClick={() => setTreeDoc(null)}
          >
            <div
              className="w-full max-w-5xl h-[88dvh] rounded-2xl border border-[#E6E2DA] bg-[#FAF9F6] shadow-2xl overflow-hidden flex flex-col min-h-0"
              onClick={(e) => e.stopPropagation()}
            >
              <DocumentKnowledgeTree
                documentId={treeDoc.id || treeDoc._id}
                documentMeta={treeDoc}
                onAskAi={(query) => {
                  if (!query) return;
                  selectDocument(treeDoc);
                  setPendingPrompt(query);
                  setTreeDoc(null);
                  setActiveSection("chat");
                }}
                onJumpToPage={(pageNumber, nodeData) => {
                  const highlightSnippet =
                    nodeData?.highlightQuery ||
                    nodeData?.summary ||
                    nodeData?.title ||
                    "";
                  selectDocument(treeDoc);
                  openCitationPreview({
                    documentId: treeDoc.id || treeDoc._id,
                    fileName: treeDoc.name || treeDoc.title || "Document.pdf",
                    pageNumber: pageNumber || 1,
                    pageCount: treeDoc.pages || treeDoc.totalPageCount,
                    ...(highlightSnippet
                      ? {
                          text: highlightSnippet,
                          snippet: highlightSnippet,
                          highlightText: highlightSnippet,
                        }
                      : {}),
                  });
                  setTreeDoc(null);
                  setActiveSection("chat");
                }}
                onClose={() => setTreeDoc(null)}
              />
            </div>
          </div>,
          document.body
        )}
    </motion.div>
  );
}

export default DocumentsView;
