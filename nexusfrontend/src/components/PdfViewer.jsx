"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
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
  Download,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import API_BASE_URL, { API_BASE_URL as NamedApiBaseUrl } from "@/lib/apiBaseUrl";
import { getPdfData } from "@/lib/pdfCache";

// Configure react-pdf worker in client environment
if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
}

const slideVariants = {
  enter: (dir) => ({ x: dir > 0 ? 40 : -40, opacity: 0 }),
  center: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.16, ease: [0.23, 1, 0.32, 1] },
  },
  exit: (dir) => ({
    x: dir < 0 ? 40 : -40,
    opacity: 0,
    transition: { duration: 0.12, ease: "easeIn" },
  }),
};

export default function PdfViewer({
  isOpen,
  onClose,
  documentId,
  pdfUrl,
  fileName,
  pageCount = 0,
  initialPage = 1,
  highlightSnippet = "",
  apiBaseUrl,
}) {
  const [mounted, setMounted] = useState(false);
  const [pageNumber, setPageNumber] = useState(initialPage);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [totalPages, setTotalPages] = useState(pageCount || 1);
  const [direction, setDirection] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [rotation, setRotation] = useState(0);
  const [documentLoading, setDocumentLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [pdfFile, setPdfFile] = useState(null);
  const [containerWidth, setContainerWidth] = useState(null);

  const containerRef = useRef(null);
  const resizeTimerRef = useRef(null);

  // Synchronize initial page and total count props when values change
  const [prevInitialPage, setPrevInitialPage] = useState(initialPage);
  if (initialPage !== prevInitialPage) {
    setPrevInitialPage(initialPage);
    if (initialPage && initialPage > 0) {
      setPageNumber(initialPage);
      setPageInput(String(initialPage));
    }
  }

  const [prevPageCount, setPrevPageCount] = useState(pageCount);
  if (pageCount !== prevPageCount) {
    setPrevPageCount(pageCount);
    if (pageCount && pageCount > 0) {
      setTotalPages(pageCount);
    }
  }

  const currentDocKey = `${documentId || ""}-${pdfUrl || ""}`;
  const [prevDocKey, setPrevDocKey] = useState(currentDocKey);
  if (currentDocKey !== prevDocKey) {
    setPrevDocKey(currentDocKey);
    setPdfFile(null);
    setDocumentLoading(true);
    setHasError(false);
    setErrorMessage("");
  }

  // Mount detection for React portal
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const baseUrl = (apiBaseUrl || API_BASE_URL || NamedApiBaseUrl || "http://localhost:5000").replace(/\/$/, "");

  // Load PDF as an in-memory authenticated ArrayBuffer with memoized file identity (IDM-proof)
  useEffect(() => {
    let isCancelled = false;

    if (!isOpen || (!documentId && !pdfUrl)) {
      return;
    }

    getPdfData({
      documentId,
      customUrl: pdfUrl,
      baseUrl,
      forceRefresh: retryKey > 0,
    })
      .then((data) => {
        if (!isCancelled) {
          setPdfFile(data);
          setHasError(false);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.error("[PdfViewer] Failed to fetch PDF binary:", err);
          setHasError(true);
          setDocumentLoading(false);
          setPageLoading(false);
          setErrorMessage(err?.message || "Failed to load PDF document.");
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [isOpen, documentId, pdfUrl, baseUrl, retryKey]);

  // Debounce ResizeObserver by 120ms to stabilize page width and prevent canvas thrashing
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

  // Document load callbacks
  const onDocumentLoadSuccess = useCallback(({ numPages }) => {
    setTotalPages(numPages);
    setDocumentLoading(false);
    setHasError(false);
    setErrorMessage("");
  }, []);

  const onDocumentLoadError = useCallback((error) => {
    console.error("[PdfViewer] Document load error:", error);
    setHasError(true);
    setDocumentLoading(false);
    setPageLoading(false);
    setErrorMessage(error?.message || "Failed to load PDF document.");
  }, []);

  // Custom text renderer to highlight matching snippet tokens
  const textRenderer = useMemo(() => {
    if (!highlightSnippet || !highlightSnippet.trim()) return undefined;

    const cleanSnippet = highlightSnippet.replace(/[^\w\s]/g, " ").trim();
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
  }, [highlightSnippet]);

  // When page renders, auto-scroll to the first highlighted word
  const handlePageRenderSuccess = useCallback(() => {
    setPageLoading(false);
    if (highlightSnippet) {
      setTimeout(() => {
        const match = containerRef.current?.querySelector('[data-highlight-match="true"]');
        if (match) {
          match.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 180);
    }
  }, [highlightSnippet]);

  const paginate = useCallback(
    (newDirection) => {
      const target = pageNumber + newDirection;
      if (target >= 1 && target <= totalPages) {
        setDirection(newDirection);
        setPageNumber(target);
        setPageInput(String(target));
        setPageLoading(true);
      }
    },
    [pageNumber, totalPages]
  );

  const handlePageInputSubmit = () => {
    const parsed = parseInt(pageInput, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= totalPages) {
      setDirection(parsed > pageNumber ? 1 : -1);
      setPageNumber(parsed);
      setPageLoading(true);
    } else {
      setPageInput(String(pageNumber));
    }
  };

  const handleDownload = () => {
    if (!pdfFile?.data && !documentId) return;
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

  const handleRetry = () => {
    setHasError(false);
    setDocumentLoading(true);
    setRetryKey((k) => k + 1);
  };

  // Keyboard navigation (ArrowLeft / ArrowRight / Escape)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowLeft") {
        paginate(-1);
      } else if (e.key === "ArrowRight") {
        paginate(1);
      } else if (e.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, paginate, onClose]);

  if (!isOpen || !mounted) return null;

  const modalNode = (
    <div
      className="fixed inset-0 z-[999999] flex items-center justify-center p-2 sm:p-4 bg-black/50 dark:bg-black/70 select-none"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative w-full max-w-6xl h-[92vh] bg-surface border border-border-subtle rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Toolbar */}
        <div className="h-14 px-4 bg-surface-elevated border-b border-border-subtle flex items-center justify-between shrink-0 gap-3">
          <div className="min-w-0 flex items-center gap-2">
            <span className="font-mono text-[9px] font-bold text-citation-accent bg-citation-bg px-1.5 py-0.5 rounded border border-citation-border shrink-0">
              VECTOR PDF
            </span>
            <h3 className="text-xs sm:text-sm font-bold text-text-primary truncate" title={fileName}>
              {fileName || "Document Preview"}
            </h3>
            {highlightSnippet && (
              <span className="hidden md:inline-flex items-center gap-1 font-mono text-[9px] text-citation-accent bg-citation-bg border border-citation-border px-1.5 py-0.5 rounded shrink-0">
                Grounding Highlight Active
              </span>
            )}
          </div>

          {/* Navigation & Zoom Controls */}
          <div className="hidden sm:flex items-center gap-1.5 bg-surface border border-border-subtle px-2 py-1 rounded-xl shadow-xs">
            <button
              type="button"
              onClick={() => paginate(-1)}
              disabled={pageNumber <= 1}
              className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer active:scale-[0.97] transition-transform"
              title="Previous Page (Left Arrow)"
              aria-label="Previous Page"
            >
              <ChevronLeft size={14} />
            </button>

            <div className="flex items-center gap-1">
              <input
                type="text"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={handlePageInputSubmit}
                onKeyDown={(e) => e.key === "Enter" && handlePageInputSubmit()}
                aria-label="Current page number"
                className="w-10 text-center font-mono text-[11px] font-bold text-text-primary bg-surface-elevated border border-border-subtle rounded py-0.5 outline-none focus:border-accent"
              />
              <span className="font-mono text-[11px] font-semibold text-text-muted">
                / {totalPages}
              </span>
            </div>

            <button
              type="button"
              onClick={() => paginate(1)}
              disabled={pageNumber >= totalPages}
              className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer active:scale-[0.97] transition-transform"
              title="Next Page (Right Arrow)"
              aria-label="Next Page"
            >
              <ChevronRight size={14} />
            </button>

            <div className="w-px h-3.5 bg-border-subtle mx-1" />

            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.6, s - 0.15))}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer active:scale-[0.97] transition-transform"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut size={13} />
            </button>

            <span className="font-mono text-[10px] text-text-muted min-w-8 text-center">
              {Math.round(scale * 100)}%
            </span>

            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.5, s + 0.15))}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer active:scale-[0.97] transition-transform"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn size={13} />
            </button>

            <div className="w-px h-3.5 bg-border-subtle mx-1" />

            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer active:scale-[0.97] transition-transform"
              title="Rotate 90°"
              aria-label="Rotate 90 degrees"
            >
              <RotateCw size={13} />
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-surface hover:bg-surface-elevated border border-border-subtle text-text-primary text-xs font-semibold rounded-xl cursor-pointer active:scale-[0.97] transition-all"
              title="Download Original PDF"
              aria-label="Download Original PDF"
            >
              <Download size={13} />
              <span className="hidden sm:inline">Download</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-xl cursor-pointer active:scale-[0.97] transition-colors"
              title="Close (Esc)"
              aria-label="Close PDF Viewer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Viewport Stage */}
        <div
          ref={containerRef}
          className="flex-1 w-full h-full overflow-auto bg-canvas flex items-center justify-center relative p-4 overscroll-contain"
        >
          {/* Loading Indicator */}
          {(documentLoading || pageLoading) && !hasError && (
            <div className="absolute z-20 flex flex-col items-center justify-center gap-2 bg-surface/95 backdrop-blur-xs px-5 py-3.5 rounded-2xl shadow-sm border border-border-subtle">
              <Loader2 size={22} className="animate-spin text-citation-accent" />
              <span className="text-xs font-mono text-text-secondary font-medium">
                {documentLoading ? "Loading PDF document..." : `Rendering page ${pageNumber}...`}
              </span>
            </div>
          )}

          {/* Error State */}
          {hasError && (
            <div className="z-10 flex flex-col items-center justify-center gap-3 p-6 text-center max-w-md bg-surface border border-citation-border rounded-2xl shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-citation-bg border border-citation-border flex items-center justify-center text-citation-accent">
                <AlertCircle size={20} />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-text-primary">
                  Unable to load PDF document
                </h4>
                <p className="text-xs text-text-muted leading-relaxed">
                  {errorMessage || "The vector stream could not be loaded into memory. You can retry or open the file directly."}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle text-text-primary text-xs font-semibold rounded-xl cursor-pointer active:scale-[0.97] transition-all shadow-xs"
                >
                  <RefreshCw size={12} />
                  <span>Retry Stream</span>
                </button>
              </div>
            </div>
          )}

          {/* Native Vector react-pdf Document & Page Viewport (ArrayBuffer in-memory) */}
          {pdfFile && !hasError && (
            <div className="relative flex items-center justify-center m-auto">
              <Document
                file={pdfFile}
                onLoadSuccess={onDocumentLoadSuccess}
                onLoadError={onDocumentLoadError}
                loading={null}
                className="flex items-center justify-center"
              >
                <AnimatePresence initial={false} custom={direction} mode="wait">
                  <motion.div
                    key={`${documentId}-${pageNumber}`}
                    custom={direction}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="flex items-center justify-center"
                  >
                    <Page
                      pageNumber={pageNumber}
                      width={containerWidth ? Math.min(containerWidth - 48, 1100) * scale : undefined}
                      rotate={rotation}
                      renderTextLayer={true}
                      renderAnnotationLayer={true}
                      customTextRenderer={textRenderer}
                      onRenderSuccess={handlePageRenderSuccess}
                      loading={null}
                      className="shadow-xl rounded-lg overflow-hidden bg-white border border-slate-200/90 select-text"
                    />
                  </motion.div>
                </AnimatePresence>
              </Document>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}

export const MediaViewerModal = PdfViewer;
