"use client";

import React, { memo, useEffect } from "react";
import { Handle, Position, useUpdateNodeInternals } from "@xyflow/react";
import { motion } from "framer-motion";
import {
  FileText,
  Sparkles,
  BookOpen,
  ChevronDown,
  ChevronRight,
  X,
  Layers,
} from "lucide-react";

const CARD_SPRING = {
  type: "spring",
  stiffness: 280,
  damping: 26,
};

function DocumentTreeNode({ data }) {
  const {
    id,
    type = "topic",
    title,
    summary = "",
    pageStart = 1,
    pageEnd = 1,
    totalPages,
    totalChunks = 0,
    subtopicCount = 0,
    direction = "TB",
    isSelected = false,
    isExpanded = false,
    isMatch = false,
    isDimmed = false,
    onSelectNode,
    onCollapseNode,
    onToggleSubtopics,
    onAskAi,
    onJumpToPage,
  } = data;

  const updateNodeInternals = useUpdateNodeInternals();

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, direction, isSelected, isExpanded, updateNodeInternals]);

  const targetPos = direction === "LR" ? Position.Left : Position.Top;
  const sourcePos = direction === "LR" ? Position.Right : Position.Bottom;
  const pageLabel =
    pageEnd > pageStart ? `Pages ${pageStart}–${pageEnd}` : `Page ${pageStart}`;

  const handleCardClick = (e) => {
    e.stopPropagation();
    onSelectNode?.(id);
  };

  const handleCollapseSelf = (e) => {
    e.stopPropagation();
    onCollapseNode?.(id);
  };

  const handleAsk = (e) => {
    e.stopPropagation();
    onAskAi?.(data);
  };

  const handleJump = (e) => {
    e.stopPropagation();
    onJumpToPage?.(data);
  };

  const handleToggleKids = (e) => {
    e.stopPropagation();
    onToggleSubtopics?.(id);
  };

  const borderClass = isSelected
    ? "border-[#D95D39] shadow-[0_12px_32px_-8px_rgba(217,93,57,0.18)]"
    : isMatch
    ? "border-[#D95D39]/75 ring-2 ring-[#D95D39]/25 shadow-sm"
    : "border-[#E6E2DA] hover:border-[#D95D39]/55 shadow-xs hover:shadow-md";

  const dimClass = isDimmed ? "opacity-35" : "opacity-100";

  // 1. ROOT PDF NODE
  if (type === "root") {
    return (
      <motion.div
        layout
        transition={CARD_SPRING}
        onClick={handleCardClick}
        className={`relative ${
          isSelected ? "w-[324px]" : "w-[300px]"
        } rounded-2xl border bg-[#FFFFFF] p-3.5 text-[#1C1917] cursor-pointer transition-colors duration-200 ${borderClass} ${dimClass}`}
      >
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#D95D39]/10 border border-[#D95D39]/25 flex items-center justify-center text-[#D95D39] shrink-0">
            <FileText size={17} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D95D39]">
                Document Root
              </span>
              {isSelected && (
                <button
                  type="button"
                  onClick={handleCollapseSelf}
                  className="p-0.5 rounded-md text-[#8C857B] hover:text-[#1C1917] hover:bg-[#F5F2EB] cursor-pointer"
                  aria-label="Collapse root card"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <h4
              className="text-[13px] font-bold text-[#1C1917] truncate mt-0.5"
              title={title}
            >
              {title}
            </h4>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#F5F2EB] border border-[#E6E2DA] text-[#57534E]">
                {totalPages || pageEnd || 1} Pages
              </span>
              {totalChunks > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#F5F2EB] border border-[#E6E2DA] text-[#57534E]">
                  {totalChunks} Chunks
                </span>
              )}
            </div>
          </div>
        </div>

        {summary && (
          <p
            className={`mt-2.5 text-xs leading-relaxed text-[#44403C] ${
              isSelected ? "" : "line-clamp-2"
            }`}
          >
            {summary}
          </p>
        )}

        {isSelected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.16 }}
            className="mt-3 pt-2.5 border-t border-[#E6E2DA] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleAsk}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-xs font-semibold transition-colors cursor-pointer active:scale-[0.98]"
            >
              <Sparkles size={12} />
              <span>Ask AI</span>
            </button>
            <button
              type="button"
              onClick={handleJump}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F5F2EB] hover:bg-[#EBE6DC] text-[#1C1917] border border-[#E6E2DA] text-xs font-semibold transition-colors cursor-pointer active:scale-[0.98]"
            >
              <BookOpen size={12} />
              <span>Page 1</span>
            </button>
          </motion.div>
        )}

        <Handle
          type="source"
          position={sourcePos}
          className="!w-2 !h-2 !bg-[#D95D39] !border !border-white"
        />
      </motion.div>
    );
  }

  // 2. TOPIC NODE (Major Document Theme)
  if (type === "topic") {
    return (
      <motion.div
        layout
        transition={CARD_SPRING}
        onClick={handleCardClick}
        className={`relative ${
          isSelected ? "w-[326px]" : "w-[272px]"
        } rounded-2xl border bg-[#FFFFFF] p-3.5 text-[#1C1917] cursor-pointer transition-colors duration-200 ${borderClass} ${dimClass}`}
      >
        <Handle
          type="target"
          position={targetPos}
          className="!w-2 !h-2 !bg-[#D6D1C7] !border !border-white"
        />

        {/* Subtle Left Terracotta Indicator */}
        <div
          className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-full transition-colors ${
            isSelected || isExpanded ? "bg-[#D95D39]" : "bg-[#E6E2DA]"
          }`}
        />

        <div className="pl-2">
          <div className="flex items-start justify-between gap-2">
            <h4
              className={`text-[13px] font-semibold text-[#1C1917] leading-snug ${
                isSelected ? "" : "line-clamp-2"
              }`}
              title={title}
            >
              {title}
            </h4>
            {isSelected && (
              <button
                type="button"
                onClick={handleCollapseSelf}
                className="p-1 rounded-lg text-[#8C857B] hover:text-[#1C1917] hover:bg-[#F5F2EB] shrink-0 cursor-pointer"
                aria-label="Collapse topic card"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span className="px-2 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E2DA] font-mono text-[10px] font-medium text-[#57534E]">
              {pageLabel}
            </span>
            {subtopicCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D95D39]/10 border border-[#D95D39]/20 font-mono text-[10px] font-semibold text-[#D95D39]">
                <Layers size={10} />
                <span>{subtopicCount} sub-topics</span>
              </span>
            )}
          </div>

          {isSelected && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.16 }}
              className="mt-2.5 space-y-3"
            >
              {summary && (
                <p className="text-xs leading-relaxed text-[#44403C] select-text">
                  {summary}
                </p>
              )}

              {/* Primary Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAsk}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-xs font-semibold transition-colors cursor-pointer active:scale-[0.98]"
                >
                  <Sparkles size={12} />
                  <span>Ask AI</span>
                </button>
                <button
                  type="button"
                  onClick={handleJump}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F2EB] hover:bg-[#EBE6DC] text-[#1C1917] border border-[#E6E2DA] text-xs font-semibold transition-colors cursor-pointer active:scale-[0.98]"
                >
                  <BookOpen size={12} />
                  <span>Jump to Page</span>
                </button>
              </div>

              {/* Explore Sub-Topics (+N) Toggle */}
              {subtopicCount > 0 && (
                <button
                  type="button"
                  onClick={handleToggleKids}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer active:scale-[0.98] ${
                    isExpanded
                      ? "bg-[#D95D39]/10 border-[#D95D39]/35 text-[#D95D39]"
                      : "bg-[#FAF9F6] hover:bg-[#F5F2EB] border-[#E6E2DA] text-[#1C1917]"
                  }`}
                >
                  {isExpanded ? (
                    <>
                      <ChevronDown size={13} />
                      <span>Hide Sub-Topics</span>
                    </>
                  ) : (
                    <>
                      <ChevronRight size={13} />
                      <span>Explore Sub-Topics (+{subtopicCount})</span>
                    </>
                  )}
                </button>
              )}
            </motion.div>
          )}
        </div>

        {subtopicCount > 0 && (
          <Handle
            type="source"
            position={sourcePos}
            className={`!w-2 !h-2 !border !border-white ${
              isExpanded ? "!bg-[#D95D39]" : "!bg-[#D6D1C7]"
            }`}
          />
        )}
      </motion.div>
    );
  }

  // 3. SUB-TOPIC NODE
  return (
    <motion.div
      layout
      transition={CARD_SPRING}
      onClick={handleCardClick}
      className={`relative ${
        isSelected ? "w-[296px]" : "w-[242px]"
      } rounded-2xl border bg-[#FFFFFF] p-3 text-[#1C1917] cursor-pointer transition-colors duration-200 ${borderClass} ${dimClass}`}
    >
      <Handle
        type="target"
        position={targetPos}
        className="!w-2 !h-2 !bg-[#D95D39] !border !border-white"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="inline-block px-2 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E2DA] font-mono text-[10px] font-medium text-[#57534E]">
            {pageLabel}
          </span>
          <h4
            className={`text-xs font-semibold text-[#1C1917] leading-snug mt-1.5 ${
              isSelected ? "" : "line-clamp-2"
            }`}
            title={title}
          >
            {title}
          </h4>
        </div>
        {isSelected && (
          <button
            type="button"
            onClick={handleCollapseSelf}
            className="p-1 rounded-lg text-[#8C857B] hover:text-[#1C1917] hover:bg-[#F5F2EB] shrink-0 cursor-pointer"
            aria-label="Collapse subtopic card"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {isSelected && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16 }}
          className="mt-2.5 space-y-2.5 pt-2 border-t border-[#E6E2DA]"
        >
          {summary && (
            <p className="text-[11.5px] leading-relaxed text-[#44403C] select-text">
              {summary}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAsk}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#D95D39] hover:bg-[#C24E2C] text-white text-[11px] font-semibold transition-colors cursor-pointer active:scale-[0.98]"
            >
              <Sparkles size={11} />
              <span>Ask AI</span>
            </button>
            <button
              type="button"
              onClick={handleJump}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F5F2EB] hover:bg-[#EBE6DC] text-[#1C1917] border border-[#E6E2DA] text-[11px] font-semibold transition-colors cursor-pointer active:scale-[0.98]"
            >
              <BookOpen size={11} />
              <span>Jump to Page</span>
            </button>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

export default memo(DocumentTreeNode);
