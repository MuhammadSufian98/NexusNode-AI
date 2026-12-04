"use client";

import React, { useState, useEffect, useCallback } from "react";
import { pdfjs } from "react-pdf";
import {
  ChevronRight,
  ChevronDown,
  FileText,
  Sparkles,
  Loader2,
  RefreshCw,
  FolderTree,
} from "lucide-react";
import { treeApi } from "@/services/treeApi";

// Module-level cache so switching between Preview and Key Points Tree is instantaneous
const treeCache = new Map();

/**
 * Extracts a fallback hierarchical outline directly from an in-memory PDF buffer
 * using pdf.js bookmarks or sampled page headings when /api/tree is unavailable.
 */
async function extractLocalPdfTree(pdfData, fileName, totalPagesHint) {
  if (!pdfData?.data) {
    return {
      name: fileName || "Document Outline",
      source: "local",
      children: [],
    };
  }

  const loadingTask = pdfjs.getDocument({ data: pdfData.data.slice() });
  const pdfDoc = await loadingTask.promise;

  try {
    const numPages = pdfDoc.numPages || totalPagesHint || 1;
    const outline = await pdfDoc.getOutline();

    const mapOutlineItems = async (items, depth = 0) => {
      if (!Array.isArray(items) || depth > 2) return [];
      const mapped = [];
      for (const item of items.slice(0, 24)) {
        let pageNumber = 1;
        try {
          if (item.dest) {
            const dest =
              typeof item.dest === "string"
                ? await pdfDoc.getDestination(item.dest)
                : item.dest;
            if (Array.isArray(dest) && dest[0]) {
              const pageIdx = await pdfDoc.getPageIndex(dest[0]);
              pageNumber = pageIdx + 1;
            }
          }
        } catch {
          pageNumber = 1;
        }
        const children = await mapOutlineItems(item.items, depth + 1);
        mapped.push({
          name: item.title || "Section",
          pageNumber,
          description: "",
          children,
        });
      }
      return mapped;
    };

    if (Array.isArray(outline) && outline.length > 0) {
      const children = await mapOutlineItems(outline, 0);
      if (children.length > 0) {
        return {
          name: fileName || "Document Outline",
          source: "outline",
          children,
        };
      }
    }

    // Fallback: sample up to 12 evenly-spaced pages and extract heading + key sentence
    const sampleCount = Math.min(numPages, 12);
    const step = numPages <= sampleCount ? 1 : Math.floor(numPages / sampleCount);
    const sections = [];

    for (let p = 1; p <= numPages && sections.length < sampleCount; p += step) {
      try {
        const page = await pdfDoc.getPage(p);
        const content = await page.getTextContent();
        const lines = content.items
          .map((it) => (it.str || "").trim())
          .filter((s) => s.length > 3);

        const heading =
          lines.find((l) => l.length >= 6 && l.length <= 90) || `Page ${p} Key Passage`;
        const snippet = lines.slice(0, 8).join(" ").slice(0, 180);

        sections.push({
          name: heading,
          pageNumber: p,
          description: snippet,
          children: [],
        });
      } catch {
        // skip unreadable page
      }
    }

    return {
      name: fileName || "Document Key Points",
      source: "pages",
      children: sections,
    };
  } finally {
    loadingTask.destroy();
  }
}

function TreeNodeItem({ node, depth = 0, onSelectNode }) {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const [expanded, setExpanded] = useState(depth < 1);

  const pageNum = Number(node.pageNumber) || null;

  return (
    <div className="select-none">
      <div
        className={`group flex items-start gap-2 rounded-xl px-2.5 py-2 transition-colors cursor-pointer hover:bg-surface-elevated border border-transparent hover:border-border-subtle ${
          depth === 0 ? "bg-surface/60" : ""
        }`}
        style={{ paddingLeft: `${depth * 14 + 10}px` }}
        onClick={() => {
          if (pageNum && onSelectNode) {
            onSelectNode({
              pageNumber: pageNum,
              snippet: node.description || node.name,
              title: node.name,
            });
          } else if (hasChildren) {
            setExpanded((e) => !e);
          } else if (onSelectNode) {
            onSelectNode({
              pageNumber: 1,
              snippet: node.description || node.name,
              title: node.name,
            });
          }
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((prev) => !prev);
            }}
            className="mt-0.5 p-0.5 rounded hover:bg-surface text-text-muted hover:text-text-primary shrink-0 cursor-pointer"
            aria-label={expanded ? "Collapse section" : "Expand section"}
          >
            {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
        ) : (
          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-accent/70 shrink-0 ml-1 mr-1" />
        )}

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-primary group-hover:text-accent transition-colors leading-snug">
              {node.name}
            </span>
            {pageNum && (
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-citation-bg border border-citation-border text-citation-accent shrink-0">
                p. {pageNum}
              </span>
            )}
          </div>
          {node.description && (
            <p className="text-[11px] text-text-muted leading-relaxed line-clamp-2">
              {node.description}
            </p>
          )}
        </div>
      </div>

      {hasChildren && expanded && (
        <div className="mt-0.5 space-y-0.5">
          {node.children.map((child, idx) => (
            <TreeNodeItem
              key={`${depth}-${idx}-${child.name}`}
              node={child}
              depth={depth + 1}
              onSelectNode={onSelectNode}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function DocumentTreePanel({
  documentId,
  fileName,
  pdfFile,
  totalPages,
  onSelectNode,
}) {
  const [treeData, setTreeData] = useState(() =>
    documentId && treeCache.has(String(documentId))
      ? treeCache.get(String(documentId))
      : null
  );
  const [loading, setLoading] = useState(
    Boolean(documentId && !treeCache.has(String(documentId)))
  );
  const [error, setError] = useState(null);

  const fetchAndResolveTree = useCallback(
    async (cacheKey) => {
      try {
        const res = await treeApi.buildDocumentTree(cacheKey);
        const resolved = res?.treeData || res;
        if (resolved && Array.isArray(resolved.children)) {
          treeCache.set(cacheKey, resolved);
          return resolved;
        }
      } catch {
        // Fallback to local PDF outline / page heading extraction when /api/tree is unavailable
      }

      const localTree = await extractLocalPdfTree(pdfFile, fileName, totalPages);
      treeCache.set(cacheKey, localTree);
      return localTree;
    },
    [pdfFile, fileName, totalPages]
  );

  const handleRefresh = useCallback(async () => {
    if (!documentId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchAndResolveTree(String(documentId));
      setTreeData(result);
    } catch (err) {
      setError(err?.message || "Unable to extract document key points.");
    } finally {
      setLoading(false);
    }
  }, [documentId, fetchAndResolveTree]);

  useEffect(() => {
    if (!documentId) return;
    const cacheKey = String(documentId);
    if (treeCache.has(cacheKey)) return;

    let cancelled = false;
    fetchAndResolveTree(cacheKey)
      .then((result) => {
        if (!cancelled) {
          setTreeData(result);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || "Unable to extract document key points.");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [documentId, fetchAndResolveTree]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2.5 bg-canvas">
        <Loader2 size={18} className="animate-spin text-accent" />
        <p className="text-xs font-mono text-text-secondary">
          Mapping document key points...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3 bg-canvas">
        <p className="text-xs text-text-muted max-w-xs">{error}</p>
        <button
          type="button"
          onClick={handleRefresh}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-border-subtle text-xs font-semibold text-text-primary hover:bg-surface-elevated cursor-pointer"
        >
          <RefreshCw size={12} />
          <span>Retry Outline</span>
        </button>
      </div>
    );
  }

  const children = treeData?.children || [];

  return (
    <div
      className="flex-1 w-full overflow-y-auto bg-canvas p-3 sm:p-4 space-y-3 overscroll-contain custom-scrollbar"
      data-lenis-prevent
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-accent-soft border border-accent/20 flex items-center justify-center text-accent shrink-0">
            <FolderTree size={14} />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-text-primary truncate">
              {treeData?.name || fileName || "Knowledge Tree"}
            </h4>
            <p className="font-mono text-[10px] text-text-muted">
              Click any topic to jump directly to its PDF page
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="p-1.5 rounded-lg bg-surface border border-border-subtle text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors cursor-pointer shrink-0"
          title="Refresh Knowledge Tree"
          aria-label="Refresh Knowledge Tree"
        >
          <RefreshCw size={12} />
        </button>
      </div>

      {children.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <FileText size={20} className="mx-auto text-text-muted" />
          <p className="text-xs font-semibold text-text-primary">
            No structural outline detected
          </p>
          <p className="text-[11px] text-text-muted">
            Switch to Preview or ask a question in Chat to inspect specific passages.
          </p>
        </div>
      ) : (
        <div className="space-y-1">
          {children.map((node, idx) => (
            <TreeNodeItem
              key={`root-${idx}-${node.name}`}
              node={node}
              depth={0}
              onSelectNode={onSelectNode}
            />
          ))}
        </div>
      )}
    </div>
  );
}
