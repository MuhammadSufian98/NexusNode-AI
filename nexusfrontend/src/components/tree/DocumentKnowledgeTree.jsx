"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  MiniMap,
  Controls,
  Background,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Network,
  ListTree,
  ArrowDownUp,
  ArrowLeftRight,
  Search,
  RotateCcw,
  RefreshCw,
  Loader2,
  Sparkles,
  BookOpen,
  X,
  ChevronRight,
  ChevronDown,
  AlertCircle,
} from "lucide-react";
import { documentsApi } from "@/services/documentsApi";
import DocumentTreeNode from "./DocumentTreeNode";
import AnimatedTreeEdge from "./AnimatedTreeEdge";
import { useTreeLayout } from "./useTreeLayout";

const NODE_TYPES = {
  documentTreeNode: DocumentTreeNode,
};

const EDGE_TYPES = {
  animatedTreeEdge: AnimatedTreeEdge,
};

const treeResponseCache = new Map();

/**
 * Warm Alabaster Topic Outline Row (keyboard-navigable)
 */
function TopicOutlineRow({
  nodeId,
  nodeMap,
  childrenMap,
  depth = 0,
  expandedTopicIds,
  selectedNodeId,
  matchingIds,
  hasSearch,
  onToggleSubtopics,
  onSelectNode,
  onAskAi,
  onJumpToPage,
}) {
  const node = nodeMap.get(nodeId);
  if (!node) return null;

  const kids = childrenMap.get(nodeId) || [];
  const hasKids = kids.length > 0;
  const isExpanded = depth === 0 || expandedTopicIds.has(nodeId);
  const isSelected = selectedNodeId === nodeId;
  const isMatch = hasSearch && matchingIds.has(nodeId);
  const pageLabel =
    node.pageEnd > node.pageStart
      ? `Pages ${node.pageStart}–${node.pageEnd}`
      : `Page ${node.pageStart}`;

  return (
    <div className="space-y-1">
      <div
        role="treeitem"
        aria-expanded={hasKids ? isExpanded : undefined}
        aria-selected={isSelected}
        tabIndex={0}
        onClick={() => onSelectNode(nodeId)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onSelectNode(nodeId);
          } else if (e.key === " " && hasKids && depth > 0) {
            e.preventDefault();
            onToggleSubtopics(nodeId);
          }
        }}
        style={{ marginLeft: `${depth * 18}px` }}
        className={`group rounded-2xl border p-3 transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#D95D39]/50 ${
          isSelected
            ? "bg-[#FFFFFF] border-[#D95D39] shadow-[0_10px_28px_-8px_rgba(217,93,57,0.16)]"
            : isMatch
            ? "bg-[#FFFFFF] border-[#D95D39]/60"
            : "bg-[#FFFFFF]/80 border-[#E6E2DA] hover:border-[#D95D39]/45 hover:bg-[#FFFFFF]"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            {hasKids && depth > 0 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSubtopics(nodeId);
                }}
                className="mt-0.5 p-0.5 rounded-md hover:bg-[#F5F2EB] text-[#8C857B] hover:text-[#D95D39] shrink-0 cursor-pointer"
                aria-label={isExpanded ? "Hide sub-topics" : "Explore sub-topics"}
              >
                {isExpanded ? (
                  <ChevronDown size={14} />
                ) : (
                  <ChevronRight size={14} />
                )}
              </button>
            ) : (
              <span className="mt-1.5 w-2 h-2 rounded-full bg-[#D95D39]/70 shrink-0" />
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#1C1917]">
                  {node.title}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E2DA] font-mono text-[10px] text-[#57534E]">
                  {pageLabel}
                </span>
              </div>
              {node.summary && (
                <p
                  className={`mt-1 text-xs leading-relaxed text-[#44403C] ${
                    isSelected ? "" : "line-clamp-2"
                  }`}
                >
                  {node.summary}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAskAi(node);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <Sparkles size={11} />
              <span>Ask AI</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJumpToPage(node);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F5F2EB] hover:bg-[#EBE6DC] text-[#1C1917] border border-[#E6E2DA] text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <BookOpen size={11} />
              <span className="hidden sm:inline">Page {node.pageStart}</span>
            </button>
          </div>
        </div>
      </div>

      {hasKids && isExpanded && (
        <div className="space-y-1">
          {kids.map((kidId) => (
            <TopicOutlineRow
              key={kidId}
              nodeId={kidId}
              nodeMap={nodeMap}
              childrenMap={childrenMap}
              depth={depth + 1}
              expandedTopicIds={expandedTopicIds}
              selectedNodeId={selectedNodeId}
              matchingIds={matchingIds}
              hasSearch={hasSearch}
              onToggleSubtopics={onToggleSubtopics}
              onSelectNode={onSelectNode}
              onAskAi={onAskAi}
              onJumpToPage={onJumpToPage}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function DocumentKnowledgeTreeInner({
  documentId,
  documentMeta,
  onAskAi,
  onJumpToPage,
  onClose,
}) {
  const { fitView } = useReactFlow();

  const [rawTree, setRawTree] = useState(
    () => (documentId ? treeResponseCache.get(documentId) || null : null)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useState("graph"); // "graph" | "outline"
  const [direction, setDirection] = useState("TB"); // "TB" | "LR"
  const [expandedTopicIds, setExpandedTopicIds] = useState(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const loadTree = useCallback(
    async (forceRefresh = false) => {
      if (!documentId) return;

      if (!forceRefresh && treeResponseCache.has(documentId)) {
        setRawTree(treeResponseCache.get(documentId));
        setError("");
        return;
      }

      setLoading(true);
      setError("");
      try {
        const res = await documentsApi.fetchDocumentTree(
          documentId,
          {},
          { refresh: forceRefresh }
        );
        const payload = res?.data || res;
        treeResponseCache.set(documentId, payload);
        setRawTree(payload);
        if (forceRefresh) {
          setExpandedTopicIds(new Set());
          setSelectedNodeId(null);
        }
      } catch (err) {
        setError(err?.message || "Could not load document knowledge tree.");
      } finally {
        setLoading(false);
      }
    },
    [documentId]
  );

  useEffect(() => {
    if (!documentId || treeResponseCache.has(documentId)) return;
    let active = true;
    documentsApi
      .fetchDocumentTree(documentId)
      .then((res) => {
        if (!active) return;
        const payload = res?.data || res;
        treeResponseCache.set(documentId, payload);
        setRawTree(payload);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Could not load document knowledge tree.");
      });
    return () => {
      active = false;
    };
  }, [documentId]);

  const handleSelectNode = useCallback((nodeId) => {
    setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId));
  }, []);

  const handleCollapseNode = useCallback((nodeId) => {
    setSelectedNodeId((prev) => (prev === nodeId ? null : prev));
  }, []);

  const handleToggleSubtopics = useCallback((topicId) => {
    setExpandedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) {
        next.delete(topicId);
      } else {
        next.add(topicId);
      }
      return next;
    });
  }, []);

  const handleAskNode = useCallback(
    (nodeData) => {
      if (!nodeData) return;
      const query = `Explain and summarize '${nodeData.title}' in detail.`;
      onAskAi?.(query, {
        query,
        documentId,
        pageRange: {
          start: Number(nodeData.pageStart) || 1,
          end: Number(nodeData.pageEnd || nodeData.pageStart) || 1,
        },
        topicTitle: nodeData.title,
      });
    },
    [documentId, onAskAi]
  );

  const handleJumpNode = useCallback(
    (nodeData) => {
      if (!nodeData) return;
      onJumpToPage?.(Number(nodeData.pageStart) || 1, nodeData);
    },
    [onJumpToPage]
  );

  const {
    nodes,
    edges,
    nodeMap,
    childrenMap,
    rootId,
    topicCount,
    totalPages,
    matchingIds,
  } = useTreeLayout({
    rawTree,
    documentMeta,
    direction,
    expandedTopicIds,
    selectedNodeId,
    searchQuery,
    onSelectNode: handleSelectNode,
    onCollapseNode: handleCollapseNode,
    onToggleSubtopics: handleToggleSubtopics,
    onAskAi: handleAskNode,
    onJumpToPage: handleJumpNode,
  });

  // Smooth camera auto-focus on node selection / branch expansion, and fitView on layout/search changes
  const prevFocusRef = useRef({
    docId: null,
    direction: null,
    search: "",
    selectedId: null,
    expandedKey: "",
  });

  useEffect(() => {
    if (viewMode !== "graph" || nodes.length === 0) return;

    const expandedKey = Array.from(expandedTopicIds).sort().join(",");
    const prev = prevFocusRef.current;
    const docOrDirChanged =
      prev.docId !== documentId || prev.direction !== direction;
    const searchChanged = prev.search !== searchQuery;
    const selectionChanged = prev.selectedId !== selectedNodeId;
    const expandedChanged = prev.expandedKey !== expandedKey;

    prevFocusRef.current = {
      docId: documentId,
      direction,
      search: searchQuery,
      selectedId: selectedNodeId,
      expandedKey,
    };

    if (docOrDirChanged || (searchChanged && !searchQuery.trim())) {
      const raf = requestAnimationFrame(() => {
        fitView({ padding: 0.22, duration: 480 });
      });
      return () => cancelAnimationFrame(raf);
    }

    if (searchChanged && searchQuery.trim() && matchingIds.size > 0) {
      const raf = requestAnimationFrame(() => {
        fitView({
          nodes: Array.from(matchingIds).map((id) => ({ id })),
          padding: 0.3,
          duration: 480,
          maxZoom: 1.15,
        });
      });
      return () => cancelAnimationFrame(raf);
    }

    if ((selectionChanged || expandedChanged) && selectedNodeId) {
      const kids = expandedTopicIds.has(selectedNodeId)
        ? childrenMap.get(selectedNodeId) || []
        : [];
      const branchNodeIds = [selectedNodeId, ...kids];
      const hasExpandedKids = kids.length > 0;
      const raf = requestAnimationFrame(() => {
        fitView({
          nodes: branchNodeIds.map((id) => ({ id })),
          duration: 520,
          padding: hasExpandedKids ? 0.28 : 0.38,
          maxZoom: 1.15,
        });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [
    viewMode,
    documentId,
    direction,
    nodes.length,
    expandedTopicIds,
    selectedNodeId,
    searchQuery,
    matchingIds,
    childrenMap,
    fitView,
  ]);

  const handleResetView = () => {
    fitView({ padding: 0.22, duration: 450 });
  };

  return (
    <div className="flex flex-col h-full min-h-[620px] w-full overflow-hidden bg-[#FAF9F6] text-[#1C1917] select-none relative">
      {/* Clean Frosted Alabaster Top Toolbar */}
      <div className="px-3.5 py-2.5 border-b border-[#E6E2DA] bg-[#FAF9F6]/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: View Switcher + Topic Counter Pill */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center p-0.5 rounded-xl bg-[#F5F2EB] border border-[#E6E2DA]">
            <button
              type="button"
              onClick={() => setViewMode("graph")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                viewMode === "graph"
                  ? "bg-[#FFFFFF] text-[#D95D39] shadow-2xs border border-[#E6E2DA]"
                  : "text-[#57534E] hover:text-[#1C1917] border border-transparent"
              }`}
            >
              <Network size={12} />
              <span>Visual Tree</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("outline")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                viewMode === "outline"
                  ? "bg-[#FFFFFF] text-[#D95D39] shadow-2xs border border-[#E6E2DA]"
                  : "text-[#57534E] hover:text-[#1C1917] border border-transparent"
              }`}
            >
              <ListTree size={12} />
              <span>Topic Outline</span>
            </button>
          </div>

          {topicCount > 0 && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FFFFFF] border border-[#E6E2DA] font-mono text-[10px] font-medium text-[#57534E]">
              {topicCount} Topics • {totalPages} Pages
            </span>
          )}
        </div>

        {/* Right: Search, Orientation, Reset View, Refresh Topics, Close */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="relative">
            <Search
              size={12}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8C857B] pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topics..."
              className="w-32 sm:w-40 pl-7 pr-6 py-1 rounded-xl bg-white border border-[#E6E2DA] focus:border-[#D95D39] text-[11px] text-[#1C1917] placeholder-[#8C857B] outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#8C857B] hover:text-[#1C1917] cursor-pointer"
                aria-label="Clear topic search"
              >
                <X size={11} />
              </button>
            )}
          </div>

          {viewMode === "graph" && (
            <>
              <button
                type="button"
                onClick={() =>
                  setDirection((prev) => (prev === "TB" ? "LR" : "TB"))
                }
                title={
                  direction === "TB"
                    ? "Switch to Left-Right layout"
                    : "Switch to Top-Down layout"
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-medium text-[#1C1917] transition-colors cursor-pointer"
              >
                {direction === "TB" ? (
                  <>
                    <ArrowDownUp size={12} className="text-[#D95D39]" />
                    <span className="hidden md:inline">Top-Down</span>
                  </>
                ) : (
                  <>
                    <ArrowLeftRight size={12} className="text-[#D95D39]" />
                    <span className="hidden md:inline">Left-Right</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResetView}
                title="Reset View"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-medium text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer"
              >
                <RotateCcw size={12} />
                <span className="hidden xl:inline">Reset View</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => loadTree(true)}
            disabled={loading}
            title="Refresh Topics"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[11px] font-medium text-[#1C1917] transition-colors cursor-pointer disabled:opacity-45"
          >
            <RefreshCw
              size={12}
              className={`text-[#D95D39] ${loading ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh Topics</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Structure Tree"
              aria-label="Close Structure Tree"
              className="p-1.5 rounded-xl bg-white hover:bg-[#F5F2EB] border border-[#E6E2DA] text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Main Canvas / Outline */}
      <div className="flex-1 min-h-0 relative">
        {loading && nodeMap.size === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-[#57534E] p-6">
            <Loader2 size={24} className="animate-spin text-[#D95D39]" />
            <p className="font-mono text-xs">
              Mapping document topics…
            </p>
          </div>
        ) : error && nodeMap.size === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center p-6 max-w-sm mx-auto">
            <div className="w-10 h-10 rounded-xl bg-[#D95D39]/10 border border-[#D95D39]/25 flex items-center justify-center text-[#D95D39]">
              <AlertCircle size={18} />
            </div>
            <p className="text-xs font-semibold text-[#1C1917]">{error}</p>
            <button
              type="button"
              onClick={() => loadTree(true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : nodeMap.size === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-center p-6">
            <Network size={24} className="text-[#8C857B]" />
            <p className="text-xs font-semibold text-[#1C1917]">
              No topics extracted yet
            </p>
            <p className="font-mono text-[10px] text-[#8C857B]">
              Click Refresh Topics to generate the semantic tree.
            </p>
          </div>
        ) : viewMode === "graph" ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onPaneClick={() => setSelectedNodeId(null)}
            fitView
            fitViewOptions={{ padding: 0.22 }}
            minZoom={0.28}
            maxZoom={1.75}
            proOptions={{ hideAttribution: true }}
            style={{ backgroundColor: "#FAF9F6" }}
            className="!bg-[#FAF9F6]"
          >
            <Background
              variant="dots"
              gap={22}
              size={1.25}
              color="#D6D1C7"
              bgColor="#FAF9F6"
            />
            <Controls
              showInteractive={false}
              className="!bg-white/95 !border !border-[#E6E2DA] !rounded-xl !shadow-sm [&>button]:!bg-transparent [&>button]:!border-[#E6E2DA] [&>button]:!text-[#57534E] [&>button:hover]:!bg-[#F5F2EB] [&>button:hover]:!text-[#1C1917]"
            />
            <MiniMap
              pannable
              zoomable
              nodeColor={(n) => {
                if (n.data?.isSelected) return "#D95D39";
                if (n.data?.type === "root") return "#1C1917";
                if (n.data?.type === "topic") return "#D95D39";
                return "#8C857B";
              }}
              maskColor="rgba(250, 249, 246, 0.78)"
              className="!bg-white/95 !border !border-[#E6E2DA] !rounded-xl !shadow-sm"
            />
          </ReactFlow>
        ) : (
          <div
            role="tree"
            aria-label="Document topic outline"
            className="h-full overflow-y-auto custom-scrollbar p-4 space-y-2"
            data-lenis-prevent
          >
            {rootId && (
              <TopicOutlineRow
                nodeId={rootId}
                nodeMap={nodeMap}
                childrenMap={childrenMap}
                depth={0}
                expandedTopicIds={expandedTopicIds}
                selectedNodeId={selectedNodeId}
                matchingIds={matchingIds}
                hasSearch={Boolean(searchQuery.trim())}
                onToggleSubtopics={handleToggleSubtopics}
                onSelectNode={handleSelectNode}
                onAskAi={handleAskNode}
                onJumpToPage={handleJumpNode}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function DocumentKnowledgeTree(props) {
  return (
    <ReactFlowProvider>
      <DocumentKnowledgeTreeInner key={props.documentId || "empty"} {...props} />
    </ReactFlowProvider>
  );
}
