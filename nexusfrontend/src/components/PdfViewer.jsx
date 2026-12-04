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
  AlertCircle,
  RefreshCw,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { getCachedPdfBuffer } from "@/lib/pdfCache";
import { useUiStore } from "@/store";
import CorePdfCanvas from "@/components/pdf/CorePdfCanvas";

export default function PdfViewer({ doc, onClose }) {
  if (!doc) return null;
  const documentId = String(doc._id || doc.id || doc.documentId || "");
  return <PdfViewerInner key={documentId} doc={doc} documentId={documentId} onClose={onClose} />;
}

function PdfViewerInner({ doc, documentId, onClose }) {
  const fileName = doc?.name || doc?.fileName || doc?.title || "Document.pdf";
  const initialNumPages = Number(doc?.pages || doc?.totalPageCount || doc?.pageCount || 1);

  const isFocusMode = useUiStore((state) => state.isPdfFocusMode);
  const setIsFocusMode = useUiStore((state) => state.setIsPdfFocusMode);

  const [pageNumber, setPageNumber] = useState(1);
  const [scrubPage, setScrubPage] = useState(null);
  const [pageInput, setPageInput] = useState("1");
  const [numPages, setNumPages] = useState(initialNumPages);
  const [scale, setScale] = useState(1.1);
  const [showFocusDock, setShowFocusDock] = useState(true);

  const [pdfBuffer, setPdfBuffer] = useState(null);
  const [loading, setLoading] = useState(Boolean(documentId));
  const [error, setError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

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

  // Reset global focus mode when modal unmounts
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
          setPdfBuffer(buffer);
          setLoading(false);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || "Failed to load PDF document.");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [documentId, retryCount]);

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
      setPageNumber(clamped);
      setScrubPage(null);
      setPageInput(String(clamped));
    },
    [numPages]
  );

  // Keyboard navigation: ArrowLeft, ArrowRight, Escape
  useEffect(() => {
    if (!doc) return;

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
        if (isFocusMode) {
          setIsFocusMode(false);
        } else {
          onClose?.();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [doc, pageNumber, isFocusMode, setIsFocusMode, goToPage, onClose]);

  const handleDocumentLoadSuccess = useCallback((total) => {
    setNumPages(total);
    setLoading(false);
  }, []);

  const handleDocumentLoadError = useCallback((err) => {
    setError(err?.message || "Failed to load PDF document.");
    setLoading(false);
  }, []);

  if (!doc || typeof document === "undefined") return null;

  const displayedPage = scrubPage ?? pageNumber;

  const handlePageInputSubmit = () => {
    const parsed = parseInt(pageInput, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= (numPages || 1)) {
      goToPage(parsed);
    } else {
      setPageInput(String(pageNumber));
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
    setScrubPage(val);
    setPageInput(String(val));
    if (scrubTimerRef.current) clearTimeout(scrubTimerRef.current);
    scrubTimerRef.current = setTimeout(() => {
      goToPage(val);
    }, 90);
  };

  // Threshold mouse-grab panning (ignores < 4px movement so clicks still work)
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

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={fileName}
      onClick={(e) => {
        if (!isFocusMode && e.target === e.currentTarget) {
          onClose?.();
        }
      }}
      className={
        isFocusMode
          ? "fixed inset-0 z-[200] bg-canvas flex flex-col h-screen w-screen select-none"
          : "fixed inset-0 z-[150] bg-black/60 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none"
      }
    >
      {/* Single outer viewer container */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={
          isFocusMode
            ? "relative flex flex-col h-full w-full bg-canvas select-none"
            : "relative w-full max-w-5xl h-[90vh] bg-surface border border-border-subtle rounded-2xl shadow-2xl flex flex-col overflow-hidden select-none"
        }
      >
        {/* Header Toolbar (hidden in Focus Mode for distraction-free reading) */}
        {!isFocusMode && (
          <div className="h-13 px-4 bg-surface-elevated border-b border-border-subtle flex items-center justify-between gap-3 shrink-0">
            <h3 className="text-xs sm:text-sm font-bold text-text-primary truncate min-w-0" title={fileName}>
              {fileName}
            </h3>

            <div className="flex items-center gap-2 shrink-0">
              {/* Page [input] of numPages */}
              <div className="flex items-center gap-1 bg-surface border border-border-subtle rounded-lg px-2 py-1">
                <span className="font-mono text-[11px] text-text-muted">Page</span>
                <input
                  type="text"
                  value={pageInput}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={handlePageInputSubmit}
                  onKeyDown={(e) => e.key === "Enter" && handlePageInputSubmit()}
                  aria-label="Current page number"
                  className="w-9 text-center font-mono text-[11px] font-bold text-text-primary bg-surface-elevated border border-border-subtle rounded py-0.5 outline-none focus:border-accent"
                />
                <span className="font-mono text-[11px] text-text-muted tabular-nums">
                  of {numPages}
                </span>
              </div>

              {/* Download */}
              {blobUrl && (
                <a
                  href={blobUrl}
                  download={fileName}
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-surface hover:bg-surface-elevated border border-border-subtle text-text-primary text-xs font-semibold rounded-lg cursor-pointer"
                  title="Download PDF"
                >
                  <Download size={13} />
                  <span className="hidden sm:inline">Download</span>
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
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border-subtle bg-surface hover:border-accent hover:text-accent text-xs font-medium text-text-primary cursor-pointer"
                title="Focus Mode"
              >
                <Maximize2 size={13} />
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
                className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface rounded-lg cursor-pointer"
                title="Close"
                aria-label="Close PDF Viewer"
              >
                <X size={16} />
              </button>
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
            data-lenis-prevent
            className="flex-1 w-full overflow-auto bg-canvas flex items-start justify-center p-4 sm:px-14 cursor-grab active:cursor-grabbing relative"
          >
            {loading && !error && (
              <div className="m-auto flex items-center gap-2 bg-surface px-4 py-3 rounded-xl border border-border-subtle shadow-sm">
                <Loader2 size={18} className="animate-spin text-accent" />
                <span className="text-xs font-mono text-text-secondary">Loading PDF document...</span>
              </div>
            )}

            {error && (
              <div className="m-auto flex flex-col items-center gap-3 p-6 text-center max-w-md bg-surface border border-border-subtle rounded-2xl shadow-sm">
                <AlertCircle size={20} className="text-accent" />
                <p className="text-xs font-bold text-text-primary">Unable to load PDF document</p>
                <p className="text-xs text-text-muted">{error}</p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setError(null);
                    setLoading(true);
                    setRetryCount((c) => c + 1);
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
                : "h-11 px-4 bg-surface-elevated border-t border-border-subtle flex items-center gap-3 shrink-0"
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
              aria-label="Modal page scrubber"
              className="flex-1 h-1.5 accent-[var(--color-accent)] cursor-pointer"
            />

            <span className="font-mono text-[11px] text-text-muted tabular-nums shrink-0">
              Page {displayedPage} of {numPages}
            </span>

            <div className="flex items-center gap-0.5 bg-surface border border-border-subtle rounded-lg p-0.5 shrink-0">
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
              <span className="font-mono text-[10px] text-text-muted px-1.5 min-w-[36px] text-center tabular-nums">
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
    </div>,
    document.body
  );
}

export const MediaViewerModal = PdfViewer;
