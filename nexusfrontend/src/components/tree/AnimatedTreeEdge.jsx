"use client";

import React, { memo } from "react";
import { BaseEdge, getBezierPath } from "@xyflow/react";

/**
 * Organic cubic Bezier edge with resting warm-stone stroke (#D6D1C7)
 * that transitions to animated warm terracotta (#D95D39) on active/expanded branches.
 */
function AnimatedTreeEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
}) {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.35,
  });

  const isActive = Boolean(data?.isActive);
  const isDimmed = Boolean(data?.isDimmed);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: isActive ? "#D95D39" : "#D6D1C7",
          strokeWidth: isActive ? 2.25 : 1.75,
          opacity: isDimmed ? 0.25 : isActive ? 0.95 : 0.85,
          transition: "stroke 220ms ease, stroke-width 220ms ease, opacity 220ms ease",
        }}
      />
      {isActive && (
        <path
          d={edgePath}
          fill="none"
          stroke="#D95D39"
          strokeWidth={2.25}
          strokeDasharray="6 6"
          strokeLinecap="round"
          style={{
            opacity: 0.85,
            pointerEvents: "none",
          }}
        >
          <animate
            attributeName="stroke-dashoffset"
            from="22"
            to="0"
            dur="1.4s"
            repeatCount="indefinite"
          />
        </path>
      )}
    </>
  );
}

export default memo(AnimatedTreeEdge);
