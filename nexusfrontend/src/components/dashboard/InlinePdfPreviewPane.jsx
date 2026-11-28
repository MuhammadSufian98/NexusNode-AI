"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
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
  Sparkles,
  CheckCircle2,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  ArrowLeft,
  RefreshCw,
  FileText,
} from "lucide-react";
import API_BASE_URL from "@/lib/apiBaseUrl";
import { getPdfData } from "@/lib/pdfCache";
import toast from "react-hot-toast";

// Configure react-pdf worker in client environment
if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
}

export default function InlinePdfPreviewPane({
  citation,
  allCitations = [],
  onSelectCitation,
  onClose,
  isExpanded = false,
  onToggleExpand,
  isMobile = false,
  isDragging = false,
}) {
  const [pageNumber, setPageNumber] = useState(Number(citation?.pageNumber) || 1);
  const [totalPages, setTotalPages] = useState(
    Number(citation?.pageCount || citation?.pages || citation?.totalPageCount) || 1
  );
  const [scale, setScale] = useState(0.95);
  const [rotation, setRotation] = useState(0);
  const [documentLoading, setDocumentLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [pdfFile, setPdfFile] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [isSnippetCollapsed, setIsSnippetCollapsed] = useState(false);
  const [containerWidth, setContainerWidth] = useState(null);

  const containerRef = useRef(null);
  const resizeTimerRef = useRef(null);
  const prevDraggingRef = useRef(isDragging);

  // Synchronize when active citation changes (0ms instant page jump)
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
        Number(citation.pageCount || citation.pages || citation.totalPageCount)
      );
    }
    if (citation?.documentId !== prevCitation?.documentId) {
      setPdfFile(null);
      setDocumentLoading(true);
    }
  }

  const documentId = citation?.documentId;
  const fileName = citation?.documentName || citation?.fileName || "Document.pdf";
  const textSnippet = citation?.textSnippet || citation?.snippet || "";
  const matchScore = citation?.similarityScore || citation?.score || 0.88;

  const baseUrl = (API_BASE_URL || "http://localhost:5000").replace(/\/$/, "");

  // Load PDF as an in-memory authenticated ArrayBuffer with memoized file identity (IDM-proof)
  useEffect(() => {
    let isCancelled = false;

    if (!documentId) return;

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
          console.error("[InlinePdfPreviewPane] Failed to fetch PDF binary:", err);
          setErrorMessage(err?.message || "Failed to load PDF preview.");
          setDocumentLoading(false);
          setPageLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [documentId, baseUrl, retryKey]);

  // Stabilize Page Width & Debounce ResizeObserver by 120ms
  useEffect(() => {
    if (!containerRef.current) return;

    const updateWidth = (entry) => {
      const width = entry?.contentRect?.width || containerRef.current?.clientWidth;
      if (!width) return;

      if (isDragging) return;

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
  }, [isDragging]);

  // Immediately commit settled width when dragging concludes
  useEffect(() => {
    if (prevDraggingRef.current && !isDragging && containerRef.current) {
      const width = containerRef.current.clientWidth;
      if (width) {
        setContainerWidth(Math.floor(width));
      }
    }
    prevDraggingRef.current = isDragging;
  }, [isDragging]);

  // Highlight snippet text tokens in text layer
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
            className="bg-rose-400/40 text-rose-950 font-semibold rounded px-0.5 border-b-2 border-rose-500 shadow-2xs"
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
    console.error("[InlinePdfPreviewPane] PDF Load Error:", error);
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
      }, 160);
    }
  }, [textSnippet]);

  // Citation navigation in list
  const currentIndex = useMemo(() => {
    if (!allCitations || allCitations.length === 0 || !citation) return -1;
    return allCitations.findIndex(
      (c) =>
        (c.documentId === citation.documentId || c.fileName === citation.fileName) &&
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

  // Keyboard navigation inside preview
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowLeft") {
        setPageNumber((p) => Math.max(1, p - 1));
        setPageLoading(true);
      } else if (e.key === "ArrowRight") {
        setPageNumber((p) => (totalPages ? Math.min(totalPages, p + 1) : p + 1));
        setPageLoading(true);
      } else if (e.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [totalPages, onClose]);

  return (
    <div className="h-full w-full flex flex-col bg-surface border border-border-subtle rounded-xl shadow-sm overflow-hidden select-none relative">
      {/* 1. COMPACT, SINGLE-ROW SYMMETRICAL HEADER CONTROLS */}
      <div className="h-12 px-3 bg-surface border-b border-border-subtle flex items-center justify-between gap-2 shrink-0">
        {/* Left: Mobile Back Button + Title & Citation Badge */}
        <div className="min-w-0 flex items-center gap-2">
          {isMobile && (
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden flex items-center gap-1 px-2 py-1 text-xs font-bold text-rose-500 hover:bg-rose-500/10 rounded-lg transition-transform active:scale-95 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to Chat</span>
            </button>
          )}

          <div className="w-6 h-6 rounded-lg bg-citation-bg border border-citation-border flex items-center justify-center text-citation-accent shrink-0">
            <Sparkles size={13} />
          </div>

          <div className="min-w-0 flex items-center gap-1.5">
            <span className="font-mono text-[9px] font-bold text-citation-accent bg-citation-bg border border-citation-border px-1.5 py-0.5 rounded shrink-0">
              Page {pageNumber} {totalPages ? `/ ${totalPages}` : ""}
            </span>
            <span
              className="text-xs font-bold text-text-primary truncate max-w-[140px] sm:max-w-[200px]"
              title={fileName}
            >
              {fileName}
            </span>
          </div>

          {matchScore && (
            <div className="hidden sm:flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 font-mono text-[9px] font-bold shrink-0">
              <CheckCircle2 size={10} />
              <span>{Math.round(matchScore * 100)}%</span>
            </div>
          )}
        </div>

        {/* Center / Navigation Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Citation List Prev / Next if multiple citations */}
          {allCitations.length > 1 && (
            <div className="flex items-center gap-0.5 bg-surface-elevated border border-border-subtle rounded-lg p-0.5">
              <button
                type="button"
                onClick={handlePrev}
                disabled={!hasPrev}
                className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer transition-transform active:scale-95"
                title="Previous citation"
                aria-label="Previous citation"
              >
                <ChevronLeft size={12} />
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
                <ChevronRight size={12} />
              </button>
            </div>
          )}

          {/* Page Flip Buttons */}
          <div className="flex items-center gap-0.5 bg-surface-elevated border border-border-subtle rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => {
                setPageNumber((p) => Math.max(1, p - 1));
                setPageLoading(true);
              }}
              disabled={pageNumber <= 1}
              className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer transition-transform active:scale-95"
              title="Previous Page"
            >
              <ChevronLeft size={12} />
            </button>
            <span className="font-mono text-[9px] font-bold text-text-primary px-1">
              p.{pageNumber}
            </span>
            <button
              type="button"
              onClick={() => {
                setPageNumber((p) => (totalPages ? Math.min(totalPages, p + 1) : p + 1));
                setPageLoading(true);
              }}
              disabled={totalPages ? pageNumber >= totalPages : false}
              className="p-1 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer transition-transform active:scale-95"
              title="Next Page"
            >
              <ChevronRight size={12} />
            </button>
          </div>

          {/* Zoom & Rotate Controls */}
          <div className="hidden md:flex items-center gap-0.5 bg-surface-elevated border border-border-subtle rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.5, s - 0.1))}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer transition-transform active:scale-95"
              title="Zoom out"
            >
              <ZoomOut size={12} />
            </button>
            <span className="font-mono text-[9px] text-text-muted px-1 min-w-[32px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.0, s + 0.1))}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer transition-transform active:scale-95"
              title="Zoom in"
            >
              <ZoomIn size={12} />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer transition-transform active:scale-95"
              title="Rotate 90°"
            >
              <RotateCw size={12} />
            </button>
          </div>

          {/* Expand Preview Toggle (70% focus / 50% split) */}
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className={`p-1.5 rounded-lg border transition-all cursor-pointer active:scale-95 hidden lg:flex ${
                isExpanded
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-500"
                  : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary"
              }`}
              title={isExpanded ? "Restore 50/50 Split" : "Expand Preview (70% Focus)"}
            >
              {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}

          {/* Download Original PDF */}
          <button
            type="button"
            onClick={handleDownload}
            className="p-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle text-text-secondary hover:text-text-primary rounded-lg transition-transform active:scale-95 cursor-pointer"
            title="Download PDF"
          >
            <Download size={13} />
          </button>

          {/* Close Preview */}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-lg transition-transform active:scale-95 cursor-pointer"
            title="Close Preview (Restore Left Sidebar)"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* 2. QUOTED SNIPPET BANNER DIRECTLY BELOW HEADER */}
      {textSnippet && (
        <div className="px-3 py-1.5 bg-surface-elevated border-b border-border-subtle shrink-0">
          <div className="border-l-2 border-rose-500 bg-surface/80 rounded-r-lg px-2.5 py-1.5 flex flex-col gap-1 border border-border-subtle/50">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[9px] font-bold text-rose-500 uppercase tracking-wide flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-rose-500 rounded-full" />
                VERBATIM CITED SNIPPET • PAGE {pageNumber}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-elevated border border-border-subtle transition-colors cursor-pointer active:scale-95"
                  title="Copy cited snippet"
                >
                  {copiedSnippet ? (
                    <>
                      <Check size={10} className="text-emerald-500" />
                      <span className="text-emerald-500">COPIED</span>
                    </>
                  ) : (
                    <>
                      <Copy size={10} />
                      <span>COPY</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsSnippetCollapsed(!isSnippetCollapsed)}
                  className="text-[9px] font-mono text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                >
                  {isSnippetCollapsed ? "Expand" : "Collapse"}
                </button>
              </div>
            </div>

            {!isSnippetCollapsed && (
              <p className="text-[11px] leading-relaxed text-text-secondary italic select-text line-clamp-2 max-h-12 overflow-y-auto custom-scrollbar">
                &ldquo;{textSnippet}&rdquo;
              </p>
            )}
          </div>
        </div>
      )}

      {/* 3. NATIVE PDF PAGE DISPLAY VIEWPORT */}
      <div
        ref={containerRef}
        className="flex-1 w-full overflow-auto bg-canvas flex items-center justify-center p-3 relative overscroll-contain"
        data-lenis-prevent
      >
        {/* Loading Indicator */}
        {(documentLoading || pageLoading) && !errorMessage && (
          <div className="absolute z-20 flex flex-col items-center justify-center gap-2 bg-surface/95 backdrop-blur-xs px-4 py-2.5 rounded-2xl shadow-sm border border-border-subtle">
            <Loader2 size={16} className="animate-spin text-citation-accent" />
            <span className="text-xs font-mono text-text-secondary">
              {documentLoading ? "Loading PDF..." : `Rendering Page ${pageNumber}...`}
            </span>
          </div>
        )}

        {/* Error Fallback */}
        {errorMessage && (
          <div className="m-auto flex flex-col items-center justify-center gap-2.5 p-5 text-center max-w-sm bg-surface rounded-2xl border border-border-subtle shadow-sm">
            <div className="w-9 h-9 rounded-xl bg-citation-bg border border-citation-border flex items-center justify-center text-citation-accent">
              <FileText size={18} />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-text-primary">
                Preview unavailable for Page {pageNumber}
              </p>
              <p className="text-[11px] text-text-muted leading-relaxed">
                {errorMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setDocumentLoading(true);
                setRetryKey((k) => k + 1);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle text-text-primary text-xs font-semibold rounded-xl active:scale-95 transition-all cursor-pointer"
            >
              <RefreshCw size={12} />
              <span>Retry Preview</span>
            </button>
          </div>
        )}

        {/* Native react-pdf Vector Page (ArrayBuffer In-Memory) */}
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
                width={containerWidth ? Math.min(containerWidth - 32, 900) * scale : undefined}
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
    </div>
  );
}
