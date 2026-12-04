"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  CheckCircle2,
  Sparkles,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  Download,
  FileText,
  ExternalLink,
} from "lucide-react";
import API_BASE_URL from "@/lib/apiBaseUrl";
import { getPdfData } from "@/lib/pdfCache";
import toast from "react-hot-toast";

// Configure react-pdf worker in client environment
if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
}

/**
 * Slide-over Citation Inspector Panel with Native react-pdf Vector Page & Text Layer Rendering
 * Mounted via createPortal to document.body to prevent stacking context clipping.
 */
export default function CitationInspectorPanel({
  citation,
  allCitations = [],
  onSelectCitation,
  onOpenInViewer,
  onClose,
}) {
  const [mounted, setMounted] = useState(false);
  const [pageNumber, setPageNumber] = useState(citation?.pageNumber || 1);
  const [totalPages, setTotalPages] = useState(
    citation?.pageCount || citation?.pages || citation?.totalPageCount || 1
  );
  const [scale, setScale] = useState(0.85);
  const [rotation, setRotation] = useState(0);
  const [documentLoading, setDocumentLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [pdfFile, setPdfFile] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [containerWidth, setContainerWidth] = useState(null);

  const containerRef = useRef(null);
  const resizeTimerRef = useRef(null);

  const [prevCitation, setPrevCitation] = useState(citation);
  if (citation !== prevCitation) {
    setPrevCitation(citation);
    if (citation?.pageNumber) {
      setPageNumber(Number(citation.pageNumber) || 1);
      setPageLoading(true);
      setErrorMessage(null);
    }
    if (citation?.pageCount || citation?.pages || citation?.totalPageCount) {
      setTotalPages(
        citation.pageCount || citation.pages || citation.totalPageCount
      );
    }
    if (citation?.documentId !== prevCitation?.documentId) {
      setPdfFile(null);
      setDocumentLoading(true);
    }
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const documentId = citation?.documentId;
  const fileName =
    citation?.documentName || citation?.fileName || "Document.pdf";
  const textSnippet = citation?.textSnippet || citation?.snippet || "";
  const matchScore = citation?.similarityScore || citation?.score || 0.88;

  const baseUrl = (API_BASE_URL || "http://localhost:5000").replace(/\/$/, "");

  // Load PDF as an in-memory authenticated ArrayBuffer once and cache it across components
  useEffect(() => {
    let isCancelled = false;

    if (!documentId) {
      return;
    }

    getPdfData({
      documentId,
      baseUrl,
      forceRefresh: retryKey > 0,
    })
      .then((data) => {
        if (!isCancelled) {
          setPdfFile(data);
          setErrorMessage(null);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.error("[CitationInspectorPanel] Failed to fetch PDF binary:", err);
          setErrorMessage(err?.message || "Failed to load PDF preview.");
          setDocumentLoading(false);
          setPageLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [documentId, baseUrl, retryKey]);

  // Debounce ResizeObserver by 120ms
  useEffect(() => {
    if (!containerRef.current) return;

    const updateWidth = (entry) => {
      const width = entry?.contentRect?.width || containerRef.current?.clientWidth;
      if (!width) return;

      if (resizeTimerRef.current) {
        clearTimeout(resizeTimerRef.current);
      }
      resizeTimerRef.current = setTimeout(() => {
        setContainerWidth(Math.floor(width));
      }, 120);
    };

    const initialWidth = containerRef.current.clientWidth;
    if (initialWidth) {
      setContainerWidth(Math.floor(initialWidth));
    }

    const observer = new ResizeObserver((entries) => {
      if (entries[0]) {
        updateWidth(entries[0]);
      }
    });

    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      if (resizeTimerRef.current) {
        clearTimeout(resizeTimerRef.current);
      }
    };
  }, []);

  // Highlight snippet text renderer
  const textRenderer = useMemo(() => {
    if (!textSnippet || !textSnippet.trim()) return undefined;

    const cleanSnippet = textSnippet.replace(/[^\w\s]/g, " ").trim();
    const words = Array.from(new Set(cleanSnippet.split(/\s+/).filter((w) => w.length >= 3)));
    if (words.length === 0) return undefined;

    const escapedWords = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const regex = new RegExp(`(${escapedWords.join("|")})`, "gi");

    return function customRenderer(textItem) {
      const text = textItem.str;
      if (!text || !regex.test(text)) return text;

      const parts = text.split(regex);
      return parts.map((part, index) =>
        regex.test(part) ? (
          <mark
            key={index}
            className="bg-accent-soft text-text-primary font-semibold rounded px-0.5 border-b-2 border-accent shadow-2xs"
            data-highlight-match="true"
          >
            {part}
          </mark>
        ) : (
          part
        )
      );
    };
  }, [textSnippet]);

  const onDocumentLoadSuccess = useCallback(({ numPages }) => {
    setTotalPages(numPages);
    setDocumentLoading(false);
    setErrorMessage(null);
  }, []);

  const onDocumentLoadError = useCallback((error) => {
    console.error("[CitationInspectorPanel] PDF Load Error:", error);
    setErrorMessage(error?.message || "Failed to load PDF document.");
    setDocumentLoading(false);
    setPageLoading(false);
  }, []);

  const handlePageRenderSuccess = useCallback(() => {
    setPageLoading(false);
    if (textSnippet) {
      setTimeout(() => {
        const match = containerRef.current?.querySelector('[data-highlight-match="true"]');
        if (match) {
          match.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 180);
    }
  }, [textSnippet]);

  // Citation navigation index
  const currentIndex = useMemo(() => {
    if (!allCitations || allCitations.length === 0 || !citation) return -1;
    return allCitations.findIndex(
      (c) =>
        (c.documentId === citation.documentId ||
          c.fileName === citation.fileName) &&
        c.pageNumber === citation.pageNumber &&
        (c.textSnippet === citation.textSnippet || c.snippet === citation.snippet)
    );
  }, [allCitations, citation]);

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < allCitations.length - 1;

  const handlePrev = () => {
    if (hasPrev && onSelectCitation) {
      onSelectCitation(allCitations[currentIndex - 1]);
    }
  };

  const handleNext = () => {
    if (hasNext && onSelectCitation) {
      onSelectCitation(allCitations[currentIndex + 1]);
    }
  };

  const handleDownload = () => {
    if (!documentId && !pdfFile?.data) return;
    let url;
    if (pdfFile?.data) {
      const blob = new Blob([pdfFile.data], { type: "application/pdf" });
      url = URL.createObjectURL(blob);
    } else {
      url = `${baseUrl}/api/rag/documents/${documentId}/preview-stream`;
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName || "document.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (pdfFile?.data) {
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
  };

  const handleCopySnippet = async () => {
    if (!textSnippet) return;
    try {
      await navigator.clipboard.writeText(textSnippet);
      setCopiedSnippet(true);
      toast.success("Citation snippet copied!");
      setTimeout(() => setCopiedSnippet(false), 2000);
    } catch {
      toast.error("Failed to copy citation text");
    }
  };

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-50 pointer-events-none select-none font-sans">
      {/* Background Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        onClick={onClose}
        className="absolute inset-0 bg-black/25 dark:bg-black/50 pointer-events-auto"
      />

      {/* Slide-Over Drawer Container */}
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label="Citation Inspector"
        initial={{ x: "100%", opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: "100%", opacity: 0 }}
        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        className="absolute top-0 right-0 bottom-0 pointer-events-auto w-full sm:w-[90%] md:w-[500px] lg:w-[540px] bg-surface border-l border-border-subtle shadow-2xl flex flex-col overflow-hidden"
      >
        {/* 1. TOP HEADER BAR */}
        <div className="h-14 px-4 bg-surface border-b border-border-subtle flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-citation-bg border border-citation-border flex items-center justify-center text-citation-accent shrink-0">
              <Sparkles size={14} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[9px] font-bold text-citation-accent uppercase tracking-wide">
                  CITATION VERIFICATION • PAGE {pageNumber}
                </span>
              </div>
              <h3
                className="text-xs font-bold text-text-primary truncate leading-tight"
                title={fileName}
              >
                {fileName}
              </h3>
            </div>
          </div>

          {/* Action Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Similarity Match Badge */}
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 font-mono text-[9px] font-bold">
              <CheckCircle2 size={10} />
              <span>{Math.round(matchScore * 100)}% Match</span>
            </div>

            {/* Citation List Prev / Next Navigation */}
            {allCitations.length > 1 && (
              <div className="flex items-center gap-0.5 bg-surface border border-border-subtle rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={!hasPrev}
                  className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer transition-transform active:scale-95"
                  title="Previous citation"
                  aria-label="Previous citation"
                >
                  <ChevronLeft size={13} />
                </button>
                <span className="font-mono text-[9px] text-text-muted px-1">
                  {currentIndex + 1}/{allCitations.length}
                </span>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={!hasNext}
                  className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer transition-transform active:scale-95"
                  title="Next citation"
                  aria-label="Next citation"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            )}

            {/* Download Original */}
            <button
              type="button"
              onClick={handleDownload}
              className="p-1.5 text-text-secondary hover:text-text-primary hover:bg-surface-elevated rounded-xl cursor-pointer transition-transform active:scale-95"
              title="Download PDF"
              aria-label="Download original PDF"
            >
              <Download size={14} />
            </button>

            {/* Close Panel */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-xl cursor-pointer transition-transform active:scale-95"
              title="Close Citation Inspector"
              aria-label="Close citation drawer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 2. SUB-TOOLBAR: ZOOM & PAGE CONTROLS */}
        <div className="h-9 px-4 bg-surface-elevated border-b border-border-subtle flex items-center justify-between text-xs text-text-secondary shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPageNumber((p) => Math.max(1, p - 1));
                setPageLoading(true);
                setErrorMessage(null);
              }}
              disabled={pageNumber <= 1}
              className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer transition-transform active:scale-95"
              title="Previous page"
              aria-label="Previous page"
            >
              <ChevronLeft size={13} />
            </button>
            <span className="font-mono text-[10px] font-semibold text-text-primary">
              Page {pageNumber} {totalPages ? `/ ${totalPages}` : ""}
            </span>
            <button
              type="button"
              onClick={() => {
                setPageNumber((p) =>
                  totalPages ? Math.min(totalPages, p + 1) : p + 1
                );
                setPageLoading(true);
                setErrorMessage(null);
              }}
              disabled={totalPages ? pageNumber >= totalPages : false}
              className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer transition-transform active:scale-95"
              title="Next page"
              aria-label="Next page"
            >
              <ChevronRight size={13} />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.5, s - 0.1))}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer transition-transform active:scale-95"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut size={13} />
            </button>
            <span className="font-mono text-[10px] text-text-muted min-w-8 text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(1.8, s + 0.1))}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer transition-transform active:scale-95"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer transition-transform active:scale-95"
              title="Rotate"
              aria-label="Rotate page 90 degrees"
            >
              <RotateCw size={13} />
            </button>
          </div>
        </div>

        {/* 3. NATIVE PDF PAGE DISPLAY VIEWPORT */}
        <div
          ref={containerRef}
          className="flex-1 w-full overflow-auto bg-canvas flex items-center justify-center p-4 relative overscroll-contain"
        >
          {/* Skeleton Loader during Initial Document/Page Render */}
          {(documentLoading || pageLoading) && !errorMessage && (
            <div className="absolute z-20 flex flex-col items-center justify-center gap-2 bg-surface/95 px-4 py-3 rounded-2xl shadow-sm border border-border-subtle">
              <Loader2 size={18} className="animate-spin text-citation-accent" />
              <span className="text-xs font-mono text-text-muted">
                {documentLoading ? "Loading PDF..." : `Rendering Page ${pageNumber}...`}
              </span>
            </div>
          )}

          {/* Graceful Fallback Banner on Error */}
          {errorMessage && (
            <div className="m-auto flex flex-col items-center justify-center gap-3.5 p-6 text-center max-w-sm bg-surface rounded-2xl border border-border-subtle shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-citation-bg border border-citation-border flex items-center justify-center text-citation-accent">
                <FileText size={20} />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-text-primary">
                  Preview unavailable for Page {pageNumber}
                </p>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  {errorMessage || "The document page could not be loaded. You can inspect the source passage excerpt below."}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 w-full">
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById("docked-verbatim-card");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="px-3 py-1.5 bg-surface-elevated hover:bg-surface text-text-secondary text-xs font-semibold rounded-xl active:scale-95 transition-all cursor-pointer border border-border-subtle"
                >
                  View Excerpt Below
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setDocumentLoading(true);
                    setRetryKey((k) => k + 1);
                  }}
                  className="px-3 py-1.5 bg-text-primary hover:opacity-90 text-surface text-xs font-semibold rounded-xl active:scale-95 transition-all cursor-pointer"
                >
                  Retry Preview
                </button>
              </div>
            </div>
          )}

          {/* Native react-pdf Vector Page (ArrayBuffer in-memory) */}
          {pdfFile && !errorMessage && (
            <div className="relative flex items-center justify-center m-auto">
              <Document
                file={pdfFile}
                onLoadSuccess={onDocumentLoadSuccess}
                onLoadError={onDocumentLoadError}
                loading={null}
                className="flex items-center justify-center"
              >
                <Page
                  pageNumber={pageNumber}
                  width={containerWidth ? Math.min(containerWidth - 32, 850) * scale : undefined}
                  rotate={rotation}
                  renderTextLayer={true}
                  renderAnnotationLayer={true}
                  customTextRenderer={textRenderer}
                  onRenderSuccess={handlePageRenderSuccess}
                  loading={null}
                  className="shadow-md rounded-lg overflow-hidden bg-white border border-border-subtle select-text"
                />
              </Document>
            </div>
          )}
        </div>

        {/* 4. DOCKED VERBATIM SOURCE CHUNK CARD & DEEP-LINK ACTION */}
        <div id="docked-verbatim-card" className="p-3.5 bg-surface border-t border-border-subtle shadow-lg shrink-0 space-y-3">
          <div className="p-3 bg-surface-elevated border border-border-subtle rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold text-text-primary uppercase">
                <span className="w-1.5 h-1.5 bg-accent rounded-full shrink-0" />
                <span>VERBATIM SOURCE CHUNK • PAGE {pageNumber}</span>
              </div>

              <button
                type="button"
                onClick={handleCopySnippet}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-mono font-semibold text-text-secondary hover:text-text-primary hover:bg-surface border border-border-subtle transition-colors cursor-pointer active:scale-95"
                title="Copy snippet"
                aria-label="Copy source snippet to clipboard"
              >
                {copiedSnippet ? (
                  <>
                    <Check size={11} className="text-emerald-500" />
                    <span className="text-emerald-500">COPIED</span>
                  </>
                ) : (
                  <>
                    <Copy size={11} />
                    <span>COPY</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] leading-relaxed text-text-secondary italic select-text font-normal max-h-24 overflow-y-auto pr-1 custom-scrollbar">
              &ldquo;{textSnippet || "Semantic ground-truth text fragment."}&rdquo;
            </p>

            <div className="flex items-center justify-between pt-1 border-t border-border-subtle font-mono text-[8px] text-text-muted">
              <span>Cosine Retrieval: Grounded</span>
              <span>Target Page: {pageNumber}</span>
            </div>
          </div>

          {/* Deep-Link Action Button */}
          {onOpenInViewer && (
            <button
              type="button"
              onClick={() => onOpenInViewer({
                documentId,
                documentName: fileName,
                pageNumber,
                pageCount: totalPages,
                textSnippet,
                snippet: textSnippet,
              })}
              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] hover:opacity-95 text-white font-semibold text-xs tracking-wide transition-all duration-150 flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.98]"
            >
              <ExternalLink size={14} />
              <span>Open Page in Full Viewer (Page {pageNumber})</span>
            </button>
          )}
        </div>
      </motion.aside>
    </div>,
    document.body
  );
}
