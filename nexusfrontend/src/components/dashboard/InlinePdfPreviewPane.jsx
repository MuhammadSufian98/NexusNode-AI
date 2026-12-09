"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
  Loader2,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  RefreshCw,
  FileText,
} from "lucide-react";
import { getCachedPdfBuffer } from "@/lib/pdfCache";
import { useUiStore } from "@/store";
import CorePdfCanvas from "@/components/pdf/CorePdfCanvas";
import toast from "react-hot-toast";

export default function InlinePdfPreviewPane({
  citation,
  allCitations = [],
  onSelectCitation,
  onClose,
}) {
  const documentId = citation?.documentId || null;
  const fileName = citation?.documentName || citation?.fileName || "Document.pdf";
  const snippet =
    citation?.text ||
    citation?.textSnippet ||
    citation?.snippet ||
    citation?.highlightText ||
    citation?.searchQuery ||
    citation?.quote ||
    citation?.excerpt ||
    "";
  const initialPage = Math.max(1, Number(citation?.pageNumber) || 1);
  const initialNumPages =
    Number(citation?.pageCount || citation?.pages || citation?.totalPageCount) || 1;

  const isFocusMode = useUiStore((state) => state.isPdfFocusMode);
  const setIsFocusMode = useUiStore((state) => state.setIsPdfFocusMode);

  const [navState, setNavState] = useState({
    forCitation: citation,
    pageNumber: initialPage,
    scrubPage: null,
    pageInput: String(initialPage),
  });
  const [numPagesState, setNumPagesState] = useState({
    forDocId: documentId,
    total: initialNumPages,
  });
  const [scale, setScale] = useState(1.0);
  const [showFocusDock, setShowFocusDock] = useState(true);

  const [fetchState, setFetchState] = useState({
    documentId: null,
    buffer: null,
    error: null,
    retryCount: 0,
  });
  const [copied, setCopied] = useState(false);

  const pageNumber =
    navState.forCitation === citation ? navState.pageNumber : initialPage;
  const scrubPage =
    navState.forCitation === citation ? navState.scrubPage : null;
  const pageInput =
    navState.forCitation === citation ? navState.pageInput : String(initialPage);
  const numPages =
    numPagesState.forDocId === documentId ? numPagesState.total : initialNumPages;
  const pdfBuffer =
    fetchState.documentId === documentId ? fetchState.buffer : null;
  const error =
    fetchState.documentId === documentId ? fetchState.error : null;
  const loading = Boolean(documentId) && fetchState.documentId !== documentId;

  const containerRef = useRef(null);
  const scrubTimerRef = useRef(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

  // Reset global focus mode if split-pane unmounts
  useEffect(() => {
    return () => {
      setIsFocusMode(false);
    };
  }, [setIsFocusMode]);

  // Fetch ArrayBuffer once per documentId (all setState calls happen inside async callbacks)
  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;

    getCachedPdfBuffer(documentId)
      .then((buffer) => {
        if (!cancelled) {
          setFetchState((prev) => ({
            ...prev,
            documentId,
            buffer,
            error: null,
          }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchState((prev) => ({
            ...prev,
            documentId,
            buffer: null,
            error: err?.message || "Failed to load PDF preview.",
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [documentId, fetchState.retryCount]);

  // Cleanup any pending scrub debounce timer
  useEffect(() => {
    return () => {
      if (scrubTimerRef.current) {
        clearTimeout(scrubTimerRef.current);
      }
    };
  }, []);

  // Memoized Blob URL for download, revoked on change/unmount
  const blobUrl = useMemo(
    () =>
      pdfBuffer
        ? URL.createObjectURL(new Blob([pdfBuffer], { type: "application/pdf" }))
        : null,
    [pdfBuffer]
  );

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const goToPage = useCallback(
    (next) => {
      const clamped = Math.max(1, Math.min(numPages || 1, Number(next) || 1));
      setNavState({
        forCitation: citation,
        pageNumber: clamped,
        scrubPage: null,
        pageInput: String(clamped),
      });
    },
    [numPages, citation]
  );

  // Keyboard navigation in Focus Mode
  useEffect(() => {
    if (!isFocusMode) return;
    const handleKeyDown = (e) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPage(pageNumber - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToPage(pageNumber + 1);
      } else if (e.key === "Escape") {
        e.preventDefault();
        setIsFocusMode(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFocusMode, setIsFocusMode, pageNumber, goToPage]);

  const handleDocumentLoadSuccess = useCallback(
    (total) => {
      setNumPagesState({ forDocId: documentId, total });
    },
    [documentId]
  );

  const handleDocumentLoadError = useCallback(
    (err) => {
      setFetchState((prev) => ({
        ...prev,
        documentId,
        buffer: null,
        error: err?.message || "Failed to load PDF document.",
      }));
    },
    [documentId]
  );

  const displayedPage = scrubPage ?? pageNumber;

  const handlePageInputSubmit = () => {
    const parsed = parseInt(pageInput, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= (numPages || 1)) {
      goToPage(parsed);
    } else {
      setNavState((prev) => ({
        ...prev,
        forCitation: citation,
        pageNumber,
        pageInput: String(pageNumber),
      }));
    }
  };

  const commitScrub = (val) => {
    if (scrubTimerRef.current) {
      clearTimeout(scrubTimerRef.current);
      scrubTimerRef.current = null;
    }
    goToPage(val);
  };

  const handleScrubChange = (e) => {
    e.stopPropagation();
    const val = Number(e.target.value);
    setNavState({
      forCitation: citation,
      pageNumber,
      scrubPage: val,
      pageInput: String(val),
    });
    if (scrubTimerRef.current) clearTimeout(scrubTimerRef.current);
    scrubTimerRef.current = setTimeout(() => {
      goToPage(val);
    }, 90);
  };

  const handleCopySnippet = async (e) => {
    e.stopPropagation();
    if (!snippet) return;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      toast.success("Source excerpt copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Failed to copy excerpt");
    }
  };

  // Threshold mouse-grab panning (ignores < 4px movement so clicks/text selection still work)
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest("button, input, a")) return;
    const el = containerRef.current;
    if (!el) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
  };

  const onPointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (!dragRef.current.moved && Math.hypot(dx, dy) < 4) return;
    dragRef.current.moved = true;
    const el = containerRef.current;
    if (!el) return;
    el.scrollLeft = dragRef.current.scrollLeft - dx;
    el.scrollTop = dragRef.current.scrollTop - dy;
  };

  const onPointerUp = () => {
    const wasTap = dragRef.current.active && !dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;
    if (wasTap && isFocusMode) {
      setShowFocusDock((prev) => !prev);
    }
  };

  // Citation list prev/next
  const currentCitIdx = useMemo(() => {
    if (!allCitations?.length || !citation) return -1;
    return allCitations.findIndex(
      (c) =>
        (c.documentId === citation.documentId || c.fileName === citation.fileName) &&
        Number(c.pageNumber) === Number(citation.pageNumber)
    );
  }, [allCitations, citation]);

  const paneContent = (
    <div
      className={
        isFocusMode
          ? "fixed inset-0 z-[200] bg-canvas flex flex-col h-dvh w-full select-none"
          : "relative flex flex-col h-full min-h-0 w-full bg-surface select-none overflow-hidden"
      }
    >
      {/* Header Bar (hidden in Focus Mode for distraction-free reading) */}
      {!isFocusMode && (
        <div className="h-12 px-3 bg-surface border-b border-border-subtle flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex items-center gap-2">
            <FileText size={14} className="text-accent shrink-0" />
            <span
              className="text-xs font-bold text-text-primary truncate max-w-[140px] sm:max-w-[200px]"
              title={fileName}
            >
              {fileName}
            </span>

            {allCitations.length > 1 && (
              <div className="flex items-center gap-0.5 bg-surface-elevated border border-border-subtle rounded-lg px-1 py-0.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (currentCitIdx > 0 && onSelectCitation) {
                      onSelectCitation(allCitations[currentCitIdx - 1]);
                    }
                  }}
                  disabled={currentCitIdx <= 0}
                  className="p-0.5 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer"
                  title="Previous citation"
                >
                  <ChevronLeft size={12} />
                </button>
                <span className="font-mono text-[9px] text-text-muted px-1 tabular-nums">
                  {currentCitIdx + 1}/{allCitations.length}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (
                      currentCitIdx >= 0 &&
                      currentCitIdx < allCitations.length - 1 &&
                      onSelectCitation
                    ) {
                      onSelectCitation(allCitations[currentCitIdx + 1]);
                    }
                  }}
                  disabled={currentCitIdx < 0 || currentCitIdx >= allCitations.length - 1}
                  className="p-0.5 text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer"
                  title="Next citation"
                >
                  <ChevronRight size={12} />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Page [input] of numPages */}
            <div className="flex items-center gap-1 bg-surface-elevated border border-border-subtle rounded-lg px-1.5 py-0.5">
              <span className="font-mono text-[10px] text-text-muted">Page</span>
              <input
                type="text"
                value={pageInput}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) =>
                  setNavState({
                    forCitation: citation,
                    pageNumber,
                    scrubPage,
                    pageInput: e.target.value,
                  })
                }
                onBlur={handlePageInputSubmit}
                onKeyDown={(e) => e.key === "Enter" && handlePageInputSubmit()}
                aria-label="Page number"
                className="w-8 text-center font-mono text-[10px] font-bold text-text-primary bg-surface border border-border-subtle rounded py-0.5 outline-none focus:border-accent"
              />
              <span className="font-mono text-[10px] text-text-muted tabular-nums">
                of {numPages}
              </span>
            </div>

            {/* Download */}
            {blobUrl && (
              <a
                href={blobUrl}
                download={fileName}
                onClick={(e) => e.stopPropagation()}
                className="p-1.5 bg-surface-elevated hover:bg-surface border border-border-subtle text-text-secondary hover:text-text-primary rounded-lg cursor-pointer"
                title="Download PDF"
                aria-label="Download PDF"
              >
                <Download size={13} />
              </a>
            )}

            {/* Focus Toggle */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsFocusMode(true);
                setShowFocusDock(true);
              }}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-border-subtle bg-surface-elevated hover:border-accent hover:text-accent text-[11px] font-semibold text-text-primary cursor-pointer"
              title="Focus Mode"
            >
              <Maximize2 size={12} />
              <span>Focus</span>
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsFocusMode(false);
                onClose?.();
              }}
              className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated rounded-lg cursor-pointer"
              title="Close Preview"
              aria-label="Close Preview"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Terracotta-Accented Source Grounding Card */}
      {snippet && !isFocusMode && (
        <div className="px-3 py-2 bg-surface-elevated border-b border-border-subtle shrink-0">
          <div className="border-l-4 border-[#E07A5F] bg-[#E07A5F]/10 rounded-r-lg px-3 py-2 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold text-[#C85A3F] dark:text-[#F29B82] uppercase tracking-wider">
                Referenced Passage &bull; Page {pageNumber}
              </span>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold text-text-secondary hover:text-text-primary bg-surface border border-border-subtle cursor-pointer"
              >
                {copied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
                <span>{copied ? "COPIED" : "COPY"}</span>
              </button>
            </div>
            <p className="text-xs leading-relaxed text-text-primary italic select-text line-clamp-3">
              &ldquo;{snippet}&rdquo;
            </p>
          </div>
        </div>
      )}

      {/* PDF Stage Wrapper with Edge-Middle Prev/Next Arrows */}
      <div className="relative flex-1 min-h-0 w-full flex flex-col">
        {/* Left Edge-Middle Prev Page Arrow */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goToPage(pageNumber - 1);
          }}
          disabled={pageNumber <= 1}
          aria-label="Previous Page"
          title="Previous Page"
          className="absolute left-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-surface/90 border border-border-subtle shadow-md backdrop-blur-sm hover:border-accent hover:text-accent disabled:opacity-25 disabled:pointer-events-none transition-all flex items-center justify-center cursor-pointer"
        >
          <ChevronLeft size={18} />
        </button>

        {/* Right Edge-Middle Next Page Arrow */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goToPage(pageNumber + 1);
          }}
          disabled={pageNumber >= (numPages || 1)}
          aria-label="Next Page"
          title="Next Page"
          className="absolute right-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-surface/90 border border-border-subtle shadow-md backdrop-blur-sm hover:border-accent hover:text-accent disabled:opacity-25 disabled:pointer-events-none transition-all flex items-center justify-center cursor-pointer"
        >
          <ChevronRight size={18} />
        </button>

        {/* Scrollable PDF Canvas Viewport */}
        <div
          ref={containerRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => {
            dragRef.current.active = false;
            dragRef.current.moved = false;
          }}
          className="flex-1 w-full overflow-auto bg-canvas flex items-start justify-center p-4 sm:px-14 cursor-grab active:cursor-grabbing relative"
          data-lenis-prevent
        >
          {loading && !error && (
            <div className="m-auto flex items-center gap-2 bg-surface px-4 py-2.5 rounded-xl border border-border-subtle shadow-sm">
              <Loader2 size={16} className="animate-spin text-accent" />
              <span className="text-xs font-mono text-text-secondary">Loading PDF...</span>
            </div>
          )}

          {error && (
            <div className="m-auto flex flex-col items-center gap-2.5 p-5 text-center max-w-sm bg-surface rounded-xl border border-border-subtle shadow-sm">
              <p className="text-xs font-bold text-text-primary">Preview unavailable</p>
              <p className="text-[11px] text-text-muted">{error}</p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFetchState((prev) => ({
                    documentId: null,
                    buffer: null,
                    error: null,
                    retryCount: prev.retryCount + 1,
                  }));
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-elevated border border-border-subtle rounded-lg text-xs font-semibold text-text-primary cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {pdfBuffer && !error && (
            <div className="my-auto">
              <CorePdfCanvas
                pdfBuffer={pdfBuffer}
                pageNumber={pageNumber}
                scale={scale}
                snippet={snippet}
                onDocumentLoadSuccess={handleDocumentLoadSuccess}
                onDocumentLoadError={handleDocumentLoadError}
              />
            </div>
          )}
        </div>
      </div>

      {/* Minimal Bottom Bar: Page Range Slider, Page X of Y, Zoom - / 100% / + */}
      {(!isFocusMode || showFocusDock) && (
        <div
          className={
            isFocusMode
              ? "fixed bottom-4 left-1/2 -translate-x-1/2 z-[210] w-[min(92vw,580px)] h-11 px-4 bg-surface/95 backdrop-blur-md border border-border-subtle rounded-full shadow-lg flex items-center gap-3"
              : "h-10 px-3 bg-surface border-t border-border-subtle flex items-center gap-2.5 shrink-0"
          }
        >
          <input
            type="range"
            min={1}
            max={numPages || 1}
            value={displayedPage}
            onClick={(e) => e.stopPropagation()}
            onChange={handleScrubChange}
            onPointerUp={(e) => commitScrub(Number(e.currentTarget.value))}
            aria-label="Page scrubber"
            className="flex-1 h-1.5 accent-[var(--color-accent)] cursor-pointer"
          />

          <span className="font-mono text-[10px] text-text-muted tabular-nums shrink-0">
            Page {displayedPage} of {numPages}
          </span>

          <div className="flex items-center gap-0.5 bg-surface-elevated border border-border-subtle rounded-lg p-0.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))));
              }}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <ZoomOut size={12} />
            </button>
            <span className="font-mono text-[10px] text-text-muted px-1 min-w-[34px] text-center tabular-nums">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))));
              }}
              className="p-1 text-text-secondary hover:text-text-primary cursor-pointer"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <ZoomIn size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Top-Right Unfocus Pill Button in Focus Mode */}
      {isFocusMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsFocusMode(false);
          }}
          className="fixed top-4 right-5 z-[210] h-9 px-3.5 rounded-full bg-surface border border-border-subtle shadow-md hover:border-accent text-xs font-semibold text-text-primary flex items-center gap-1.5 cursor-pointer"
        >
          <Minimize2 size={14} />
          <span>Unfocus</span>
        </button>
      )}
    </div>
  );

  if (isFocusMode && typeof document !== "undefined") {
    return createPortal(paneContent, document.body);
  }

  return paneContent;
}
