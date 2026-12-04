"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, FileText, FileJson, FileSpreadsheet } from "lucide-react";
import {
  exportChatAsBrandedPdf,
  exportChatAsJson,
  exportChatAsCsv,
} from "@/utils/chatUtils";
import toast from "react-hot-toast";

export default function ChatExportMenu({
  documentName,
  messages,
  label = null,
  align = "left",
  direction = "up",
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const handleAction = (type) => {
    setOpen(false);
    if (!messages || messages.length === 0) {
      toast.error("No messages to export");
      return;
    }

    if (type === "pdf") {
      exportChatAsBrandedPdf({ documentName, messages });
      toast.success("Opened Branded PDF print view");
    } else if (type === "json") {
      exportChatAsJson({ documentName, messages });
      toast.success("Exported JSON");
    } else if (type === "csv") {
      exportChatAsCsv({ documentName, messages });
      toast.success("Exported Excel / CSV");
    }
  };

  return (
    <div className="relative inline-flex" ref={menuRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={
          label
            ? "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-surface-elevated hover:border-accent hover:text-accent text-xs font-semibold text-text-primary transition-colors cursor-pointer"
            : "p-1 rounded hover:bg-surface-elevated text-text-muted hover:text-text-primary transition-colors cursor-pointer"
        }
        title={label || "Export response"}
        aria-label={label || "Export response"}
      >
        <Download size={13} />
        {label && <span>{label}</span>}
      </button>

      {open && (
        <div
          className={`absolute ${
            align === "right" ? "right-0" : "left-0"
          } ${
            direction === "down" ? "top-full mt-1.5" : "bottom-full mb-1.5"
          } w-48 rounded-xl bg-surface border border-border-subtle shadow-xl p-1.5 z-50 flex flex-col gap-0.5`}
        >
          <button
            type="button"
            onClick={() => handleAction("pdf")}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-text-primary hover:bg-surface-elevated hover:text-accent transition-colors text-left cursor-pointer"
          >
            <FileText size={13} className="text-accent shrink-0" />
            <span>Export Branded PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handleAction("json")}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-text-primary hover:bg-surface-elevated hover:text-accent transition-colors text-left cursor-pointer"
          >
            <FileJson size={13} className="text-text-secondary shrink-0" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => handleAction("csv")}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-text-primary hover:bg-surface-elevated hover:text-accent transition-colors text-left cursor-pointer"
          >
            <FileSpreadsheet size={13} className="text-emerald-500 shrink-0" />
            <span>Export Excel / CSV</span>
          </button>
        </div>
      )}
    </div>
  );
}
