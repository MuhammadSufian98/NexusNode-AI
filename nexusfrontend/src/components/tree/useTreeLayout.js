import { useMemo } from "react";
import { Position } from "@xyflow/react";
import dagre from "@dagrejs/dagre";

function estimateNodeSize(node, isSelected) {
  if (node.type === "root") {
    return isSelected
      ? { width: 324, height: 184 }
      : { width: 300, height: 118 };
  }

  if (node.type === "topic") {
    if (!isSelected) {
      return { width: 272, height: 92 };
    }
    const summaryLines = Math.min(4, Math.ceil((node.summary?.length || 60) / 46));
    const hasSubtopics = (node.subtopics?.length || 0) > 0;
    return {
      width: 326,
      height: 176 + summaryLines * 18 + (hasSubtopics ? 42 : 0),
    };
  }

  // subtopic
  if (!isSelected) {
    return { width: 242, height: 78 };
  }
  const summaryLines = Math.min(4, Math.ceil((node.summary?.length || 50) / 42));
  return {
    width: 296,
    height: 162 + summaryLines * 17,
  };
}

/**
 * Normalizes semantic `{ root, topics }` (or legacy `{ nodes, edges }` / nested)
 * into a clean root + topics + subtopics graph.
 */
export function normalizeSemanticTree(rawTree, documentMeta = {}) {
  const nodeMap = new Map();
  const childrenMap = new Map();
  let rootId = null;

  const ensureKids = (id) => {
    if (!childrenMap.has(id)) childrenMap.set(id, []);
    return childrenMap.get(id);
  };

  if (!rawTree || typeof rawTree !== "object") {
    return { nodeMap, childrenMap, rootId, topicCount: 0, totalPages: 0 };
  }

  const payload = rawTree.tree || rawTree;
  const fallbackPages = Number(documentMeta?.pages || documentMeta?.totalPageCount || 1) || 1;

  // 1. Primary Semantic Format: { root, topics }
  if (payload.root || Array.isArray(payload.topics)) {
    const rawRoot = payload.root || {};
    rootId = String(rawRoot.id || "root");
    const totalPages = Number(rawRoot.totalPages ?? payload.totalPages ?? fallbackPages) || fallbackPages;
    const totalChunks = Number(rawRoot.totalChunks ?? payload.totalChunks ?? 0) || 0;

    nodeMap.set(rootId, {
      id: rootId,
      type: "root",
      depth: 0,
      title: rawRoot.title || documentMeta?.name || "Document Overview",
      summary: rawRoot.summary || "",
      totalPages,
      totalChunks,
      pageStart: 1,
      pageEnd: totalPages,
      subtopics: [],
    });
    ensureKids(rootId);

    const topics = Array.isArray(payload.topics)
      ? [...payload.topics].sort(
          (a, b) =>
            (Number(a.pageStart ?? a.pageNumber ?? 1) || 1) -
            (Number(b.pageStart ?? b.pageNumber ?? 1) || 1)
        )
      : [];
    topics.forEach((topic, tIdx) => {
      const topicId = String(topic.id || `topic_${tIdx}`);
      const pageStart = Number(topic.pageStart ?? topic.pageNumber ?? 1) || 1;
      const pageEnd = Number(topic.pageEnd ?? pageStart) || pageStart;
      const subtopics = Array.isArray(topic.subtopics)
        ? [...topic.subtopics].sort(
            (a, b) =>
              (Number(a.pageStart ?? a.pageNumber ?? pageStart) || pageStart) -
              (Number(b.pageStart ?? b.pageNumber ?? pageStart) || pageStart)
          )
        : [];

      nodeMap.set(topicId, {
        id: topicId,
        type: "topic",
        depth: 1,
        parentId: rootId,
        title: topic.title || topic.name || `Topic ${tIdx + 1}`,
        summary: topic.summary || topic.excerpt || topic.description || "",
        pageStart,
        pageEnd,
        chunkCount: Number(topic.chunkCount ?? 0) || 0,
        subtopics,
      });
      ensureKids(topicId);
      ensureKids(rootId).push(topicId);

      subtopics.forEach((sub, sIdx) => {
        const subId = String(sub.id || `${topicId}_sub_${sIdx}`);
        const subStart = Number(sub.pageStart ?? sub.pageNumber ?? pageStart) || pageStart;
        const subEnd = Number(sub.pageEnd ?? subStart) || subStart;

        nodeMap.set(subId, {
          id: subId,
          type: "subtopic",
          depth: 2,
          parentId: topicId,
          title: sub.title || sub.name || `Sub-Topic ${sIdx + 1}`,
          summary: sub.summary || sub.excerpt || sub.description || "",
          pageStart: subStart,
          pageEnd: subEnd,
          chunkCount: Number(sub.chunkCount ?? 0) || 0,
          subtopics: [],
        });
        ensureKids(subId);
        ensureKids(topicId).push(subId);
      });
    });

    return {
      nodeMap,
      childrenMap,
      rootId,
      topicCount: topics.length,
      totalPages,
    };
  }

  // 2. Legacy Fallback: { nodes, edges } -> group by section/depth 1 rather than 87 raw pages
  if (Array.isArray(payload.nodes)) {
    const rawRoot = payload.nodes.find((n) => n.type === "root" || n.depth === 0) || payload.nodes[0];
    rootId = String(rawRoot?.id || "root");
    const totalPages = Number(rawRoot?.totalPages ?? fallbackPages) || fallbackPages;

    nodeMap.set(rootId, {
      id: rootId,
      type: "root",
      depth: 0,
      title: rawRoot?.title || rawRoot?.name || documentMeta?.name || "Document Overview",
      summary: rawRoot?.summary || rawRoot?.excerpt || "",
      totalPages,
      totalChunks: Number(rawRoot?.chunkCount ?? 0) || 0,
      pageStart: 1,
      pageEnd: totalPages,
      subtopics: [],
    });
    ensureKids(rootId);

    const sectionNodes = payload.nodes.filter(
      (n) => n.id !== rootId && (n.type === "section" || n.type === "topic" || n.depth === 1)
    );
    const fallbackSections =
      sectionNodes.length > 0
        ? sectionNodes
        : payload.nodes.filter((n) => n.id !== rootId).slice(0, 8);

    fallbackSections.forEach((sec, idx) => {
      const secId = String(sec.id || `topic_${idx}`);
      const pageStart = Number(sec.pageStart ?? sec.pageNumber ?? 1) || 1;
      const pageEnd = Number(sec.pageEnd ?? pageStart) || pageStart;
      nodeMap.set(secId, {
        id: secId,
        type: "topic",
        depth: 1,
        parentId: rootId,
        title: sec.title || sec.name || `Section ${idx + 1}`,
        summary: sec.summary || sec.excerpt || sec.description || "",
        pageStart,
        pageEnd,
        chunkCount: Number(sec.chunkCount ?? 0) || 0,
        subtopics: [],
      });
      ensureKids(secId);
      ensureKids(rootId).push(secId);
    });

    return {
      nodeMap,
      childrenMap,
      rootId,
      topicCount: fallbackSections.length,
      totalPages,
    };
  }

  return { nodeMap, childrenMap, rootId, topicCount: 0, totalPages: fallbackPages };
}

/**
 * Computes collision-free Dagre layout with dynamic node heights
 * for progressive disclosure (topics collapsed by default).
 */
export function useTreeLayout({
  rawTree,
  documentMeta,
  direction = "TB",
  expandedTopicIds,
  selectedNodeId = null,
  searchQuery = "",
  onSelectNode,
  onCollapseNode,
  onToggleSubtopics,
  onAskAi,
  onJumpToPage,
}) {
  return useMemo(() => {
    const { nodeMap, childrenMap, rootId, topicCount, totalPages } =
      normalizeSemanticTree(rawTree, documentMeta);

    if (!rootId || nodeMap.size === 0) {
      return {
        nodes: [],
        edges: [],
        nodeMap,
        childrenMap,
        rootId: null,
        topicCount: 0,
        totalPages,
        matchingIds: new Set(),
      };
    }

    const q = String(searchQuery || "").trim().toLowerCase();
    const matchingIds = new Set();
    if (q) {
      for (const [id, item] of nodeMap.entries()) {
        const hay = `${item.title} ${item.summary} page ${item.pageStart}`.toLowerCase();
        if (hay.includes(q)) {
          matchingIds.add(id);
        }
      }
    }

    // Progressive disclosure:
    // Always show root + topics; show subtopics ONLY if their parent topic is expanded
    // (or if search matches a subtopic).
    const visibleIds = [rootId];
    const visibleEdges = [];
    const topicIds = childrenMap.get(rootId) || [];

    for (const topicId of topicIds) {
      if (!nodeMap.has(topicId)) continue;
      visibleIds.push(topicId);
      visibleEdges.push({ source: rootId, target: topicId });

      const subIds = childrenMap.get(topicId) || [];
      const hasMatchingSub = q && subIds.some((sid) => matchingIds.has(sid));
      if (expandedTopicIds?.has(topicId) || hasMatchingSub) {
        for (const subId of subIds) {
          if (!nodeMap.has(subId)) continue;
          visibleIds.push(subId);
          visibleEdges.push({ source: topicId, target: subId });
        }
      }
    }

    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({
      rankdir: direction === "LR" ? "LR" : "TB",
      nodesep: direction === "LR" ? 36 : 42,
      ranksep: direction === "LR" ? 105 : 84,
      marginx: 28,
      marginy: 28,
    });

    for (const id of visibleIds) {
      const item = nodeMap.get(id);
      const isSelected = selectedNodeId === id;
      const dims = estimateNodeSize(item, isSelected);
      g.setNode(id, dims);
    }

    for (const edge of visibleEdges) {
      g.setEdge(edge.source, edge.target);
    }

    dagre.layout(g);

    const isHorizontal = direction === "LR";
    const sourcePosition = isHorizontal ? Position.Right : Position.Bottom;
    const targetPosition = isHorizontal ? Position.Left : Position.Top;
    const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) : null;
    const activeTopicId =
      selectedNode?.type === "topic"
        ? selectedNode.id
        : selectedNode?.type === "subtopic"
        ? selectedNode.parentId
        : null;

    const nodes = visibleIds.map((id) => {
      const item = nodeMap.get(id);
      const isSelected = selectedNodeId === id;
      const dims = estimateNodeSize(item, isSelected);
      const pos = g.node(id);
      const isExpanded = Boolean(expandedTopicIds?.has(id));
      const isMatch = q ? matchingIds.has(id) : false;
      const isDimmed = Boolean(q && !isMatch);

      return {
        id,
        type: "documentTreeNode",
        sourcePosition,
        targetPosition,
        position: {
          x: pos.x - dims.width / 2,
          y: pos.y - dims.height / 2,
        },
        data: {
          ...item,
          direction,
          isHorizontal,
          isSelected,
          isExpanded,
          isMatch,
          isDimmed,
          subtopicCount: (childrenMap.get(id) || []).length,
          onSelectNode,
          onCollapseNode,
          onToggleSubtopics,
          onAskAi,
          onJumpToPage,
        },
      };
    });

    const edges = visibleEdges.map((edge) => {
      const isActive =
        Boolean(expandedTopicIds?.has(edge.source)) ||
        Boolean(expandedTopicIds?.has(edge.target)) ||
        selectedNodeId === edge.target ||
        activeTopicId === edge.target ||
        activeTopicId === edge.source;
      const isDimmed = Boolean(
        q && !matchingIds.has(edge.source) && !matchingIds.has(edge.target)
      );

      return {
        id: `e-${edge.source}-${edge.target}`,
        source: edge.source,
        target: edge.target,
        type: "animatedTreeEdge",
        data: {
          isActive,
          isDimmed,
        },
      };
    });

    return {
      nodes,
      edges,
      nodeMap,
      childrenMap,
      rootId,
      topicCount,
      totalPages,
      matchingIds,
    };
  }, [
    rawTree,
    documentMeta,
    direction,
    expandedTopicIds,
    selectedNodeId,
    searchQuery,
    onSelectNode,
    onCollapseNode,
    onToggleSubtopics,
    onAskAi,
    onJumpToPage,
  ]);
}
