"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";

if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
}

const CMAP_URL = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/cmaps/`;
const STANDARD_FONT_DATA_URL = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/standard_fonts/`;

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Pure, deterministic Mozilla pdfjs-dist direct canvas renderer.
 * - Loads PDFDocumentProxy once per pdfBuffer (keyed strictly by [pdfBuffer]).
 * - Renders active pageNumber onto a single <canvas> in place (zero unmount, zero white flash).
 * - Extracts page.getTextContent() for selectable text and snippet phrase highlighting.
 */
export default function CorePdfCanvas({
  pdfBuffer,
  pageNumber = 1,
  scale = 1.0,
  snippet = "",
  onDocumentLoadSuccess,
  onDocumentLoadError,
  className = "",
}) {
  const canvasRef = useRef(null);
  const pdfDocRef = useRef(null);
  const renderTaskRef = useRef(null);

  const onLoadSuccessRef = useRef(onDocumentLoadSuccess);
  const onLoadErrorRef = useRef(onDocumentLoadError);
  useEffect(() => {
    onLoadSuccessRef.current = onDocumentLoadSuccess;
    onLoadErrorRef.current = onDocumentLoadError;
  }, [onDocumentLoadSuccess, onDocumentLoadError]);

  const [docState, setDocState] = useState({ buffer: null, doc: null });
  const [pageViewport, setPageViewport] = useState(null);
  const [textItems, setTextItems] = useState([]);

  const pdfDoc = pdfBuffer && docState.buffer === pdfBuffer ? docState.doc : null;

  // 1. Load PDFDocumentProxy ONCE per pdfBuffer (keyed strictly by [pdfBuffer])
  useEffect(() => {
    if (!pdfBuffer) {
      pdfDocRef.current = null;
      return;
    }

    let cancelled = false;
    let loadingTask = null;

    try {
      loadingTask = pdfjsLib.getDocument({
        data: pdfBuffer.slice(0),
        cMapUrl: CMAP_URL,
        cMapPacked: true,
        standardFontDataUrl: STANDARD_FONT_DATA_URL,
      });

      loadingTask.promise
        .then((doc) => {
          if (cancelled) {
            doc.destroy?.().catch(() => {});
            return;
          }
          pdfDocRef.current = doc;
          setDocState({ buffer: pdfBuffer, doc });
          onLoadSuccessRef.current?.(doc.numPages);
        })
        .catch((err) => {
          if (!cancelled) {
            onLoadErrorRef.current?.(err);
          }
        });
    } catch (err) {
      if (!cancelled) {
        onLoadErrorRef.current?.(err);
      }
    }

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (loadingTask) {
        loadingTask.destroy?.().catch(() => {});
      }
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy?.().catch(() => {});
        pdfDocRef.current = null;
      }
    };
  }, [pdfBuffer]);

  // 2. Render active pageNumber onto <canvas> + extract text layer (keyed by [pdfDoc, pageNumber, scale])
  useEffect(() => {
    if (!pdfDoc) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;

    const renderPage = async () => {
      // Cancel any in-flight render before starting the next page
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }

      const safePage = Math.max(1, Math.min(pdfDoc.numPages || 1, Number(pageNumber) || 1));

      try {
        const page = await pdfDoc.getPage(safePage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;

        const targetWidth = Math.floor(viewport.width * dpr);
        const targetHeight = Math.floor(viewport.height * dpr);

        // Only mutate canvas dimensions when they actually change so previous frame stays visible until overwritten
        if (canvas.width !== targetWidth) canvas.width = targetWidth;
        if (canvas.height !== targetHeight) canvas.height = targetHeight;
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        const canvasContext = canvas.getContext("2d", { alpha: false });
        if (!canvasContext) return;

        const renderContext = {
          canvasContext,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        };

        const renderTask = page.render(renderContext);
        renderTaskRef.current = renderTask;

        await renderTask.promise;
        if (cancelled) return;

        setPageViewport({
          width: viewport.width,
          height: viewport.height,
        });

        // Extract text content for selectable overlay & snippet highlighting
        const textContent = await page.getTextContent();
        if (cancelled) return;

        const positioned = [];
        for (let i = 0; i < textContent.items.length; i += 1) {
          const item = textContent.items[i];
          if (!item || typeof item.str !== "string" || !item.str) continue;

          const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
          const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 10;
          const left = tx[4];
          const top = tx[5] - fontHeight;
          const width = Math.max(1, (item.width || 0) * viewport.scale);
          const height = Math.max(8, fontHeight * 1.15);

          positioned.push({
            id: i,
            str: item.str,
            norm: normalizeText(item.str),
            left,
            top,
            width,
            height,
            fontSize: fontHeight,
          });
        }
        setTextItems(positioned);
      } catch (err) {
        if (err?.name === "RenderingCancelledException" || cancelled) {
          return;
        }
        onLoadErrorRef.current?.(err);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  // 3. Compute highlighted text item IDs from snippet without re-rendering <canvas>
  const highlightedIds = useMemo(() => {
    const matched = new Set();
    const normSnippet = normalizeText(snippet);
    if (!normSnippet || textItems.length === 0) return matched;

    // Build sliding phrase windows / meaningful words from snippet
    const words = normSnippet.split(" ").filter((w) => w.length >= 4);
    if (words.length === 0) return matched;

    // First try contiguous 3-word phrase matches across concatenated items
    const phrases = [];
    for (let i = 0; i <= words.length - 3; i += 1) {
      phrases.push(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
    }

    const joined = textItems.map((it) => it.norm).join(" ");
    const hasPhraseHit = phrases.some((p) => joined.includes(p));

    if (hasPhraseHit) {
      // Mark items whose normalized text is part of any matched 3-word phrase or 2+ word sequence
      for (let i = 0; i < textItems.length; i += 1) {
        const windowText = textItems
          .slice(Math.max(0, i - 2), Math.min(textItems.length, i + 3))
          .map((it) => it.norm)
          .join(" ");
        if (
          textItems[i].norm.length >= 3 &&
          phrases.some((p) => windowText.includes(p) || p.includes(textItems[i].norm))
        ) {
          matched.add(textItems[i].id);
        }
      }
    }

    // Fallback: if no 3-word phrase matched, highlight dense clusters of 4+ char snippet keywords
    if (matched.size === 0) {
      const keywordSet = new Set(words);
      for (let i = 0; i < textItems.length; i += 1) {
        const itemWords = textItems[i].norm.split(" ");
        if (itemWords.some((w) => w.length >= 5 && keywordSet.has(w))) {
          matched.add(textItems[i].id);
        }
      }
    }

    return matched;
  }, [textItems, snippet]);

  return (
    <div className={`flex flex-col items-center ${className}`}>
      {snippet && (
        <div className="mb-2.5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E07A5F]/15 border border-[#E07A5F]/35 text-[#C85A3F] dark:text-[#F29B82] font-mono text-[10px] font-bold uppercase tracking-wider shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E07A5F]" />
          <span>Referenced Passage &bull; Page {pageNumber}</span>
        </div>
      )}

      <div
        className="relative bg-white shadow-xl rounded-lg overflow-hidden border border-border-subtle"
        style={
          pageViewport
            ? { width: `${pageViewport.width}px`, height: `${pageViewport.height}px` }
            : undefined
        }
      >
        <canvas ref={canvasRef} className="block" />

        {pageViewport && textItems.length > 0 && (
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden pointer-events-auto"
          >
            {textItems.map((item) => {
              const isHit = highlightedIds.has(item.id);
              return (
                <span
                  key={item.id}
                  style={{
                    position: "absolute",
                    left: `${item.left}px`,
                    top: `${item.top}px`,
                    width: `${item.width}px`,
                    height: `${item.height}px`,
                    fontSize: `${item.fontSize}px`,
                    lineHeight: 1,
                  }}
                  className={
                    isHit
                      ? "text-transparent select-text whitespace-pre bg-[#E07A5F]/28 ring-1 ring-[#E07A5F]/45 rounded-[2px]"
                      : "text-transparent select-text whitespace-pre selection:bg-[#E07A5F]/25"
                  }
                >
                  {item.str}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
