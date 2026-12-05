"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  FileText,
  Folder,
  Search,
  Check,
  Plus,
  Trash2,
  X,
  Layers,
} from "lucide-react";

/**
 * Dual-section Multi-PDF & Saved Document Group selector popover
 */
export default function DocumentScopePopover(props) {
  if (!props.isOpen) return null;
  return <DocumentScopePopoverInner {...props} />;
}

function DocumentScopePopoverInner({
  isOpen,
  onClose,
  readyDocuments = [],
  selectedDocumentIds = [],
  documentGroups = [],
  activeGroupId = null,
  onApplyMulti,
  onSelectGroup,
  onCreateGroup,
  onDeleteGroup,
  allowMultiPdfGroups = true,
  maxDocumentGroups = null,
  direction = "down",
  align = "left",
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [draftIds, setDraftIds] = useState(() => selectedDocumentIds.map(String));
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [isSavingGroup, setIsSavingGroup] = useState(false);
  const popoverRef = useRef(null);

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose?.();
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return readyDocuments;
    return readyDocuments.filter((d) =>
      (d.name || d.title || "").toLowerCase().includes(q)
    );
  }, [readyDocuments, searchQuery]);

  if (!isOpen) return null;

  const toggleDoc = (docId) => {
    const idStr = String(docId);
    setDraftIds((prev) =>
      prev.includes(idStr) ? prev.filter((id) => id !== idStr) : [...prev, idStr]
    );
  };

  const allFilteredSelected =
    filteredDocs.length > 0 &&
    filteredDocs.every((d) => draftIds.includes(String(d.id || d._id)));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredDocs.map((d) => String(d.id || d._id)));
      setDraftIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([
        ...draftIds,
        ...filteredDocs.map((d) => String(d.id || d._id)),
      ]);
      setDraftIds(Array.from(merged));
    }
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim() || draftIds.length < 2 || isSavingGroup) return;
    setIsSavingGroup(true);
    try {
      const created = await onCreateGroup?.(newGroupName.trim(), draftIds);
      if (created) {
        setIsCreatingGroup(false);
        setNewGroupName("");
        onClose?.();
      }
    } finally {
      setIsSavingGroup(false);
    }
  };

  const handleApply = () => {
    if (draftIds.length === 0) return;
    onApplyMulti?.(draftIds);
    onClose?.();
  };

  const positionClasses =
    direction === "up"
      ? "bottom-full mb-2"
      : "top-full mt-2";
  const alignClasses = align === "right" ? "right-0" : "left-0";

  const isGroupLimitReached =
    typeof maxDocumentGroups === "number" &&
    maxDocumentGroups > 0 &&
    documentGroups.length >= maxDocumentGroups;
  const canCreateGroup = allowMultiPdfGroups && !isGroupLimitReached;

  return (
    <div
      ref={popoverRef}
      onClick={(e) => e.stopPropagation()}
      className={`absolute ${positionClasses} ${alignClasses} z-50 w-[min(92vw,340px)] bg-surface border border-border-subtle rounded-2xl shadow-xl overflow-hidden flex flex-col`}
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-border-subtle flex items-center justify-between bg-surface-elevated/60">
        <div className="flex items-center gap-1.5">
          <Layers size={13} className="text-accent" />
          <span className="text-xs font-bold text-text-primary">
            Document Scope
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface transition-colors cursor-pointer"
          aria-label="Close selector"
        >
          <X size={13} />
        </button>
      </div>

      <div className="max-h-[360px] overflow-y-auto custom-scrollbar p-3 space-y-3.5">
        {/* Section 1: Saved Groups */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
              Saved Groups
              {typeof maxDocumentGroups === "number" && maxDocumentGroups > 0
                ? ` (${documentGroups.length}/${maxDocumentGroups})`
                : ""}
            </span>
            {allowMultiPdfGroups ? (
              <button
                type="button"
                disabled={!isCreatingGroup && isGroupLimitReached}
                onClick={() => setIsCreatingGroup((prev) => !prev)}
                title={
                  isGroupLimitReached
                    ? `Group limit reached (${documentGroups.length}/${maxDocumentGroups})`
                    : "Create a new document group"
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:opacity-85 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Plus size={12} />
                <span>{isCreatingGroup ? "Cancel" : "New Group"}</span>
              </button>
            ) : (
              <span className="font-mono text-[9px] text-text-muted">
                Plan locked
              </span>
            )}
          </div>

          {isCreatingGroup && canCreateGroup && (
            <form
              onSubmit={handleSaveGroup}
              className="p-2.5 rounded-xl bg-surface-elevated border border-border-subtle space-y-2"
            >
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Group name (e.g. Semester 8 Core)"
                className="w-full px-2.5 py-1.5 text-xs bg-surface border border-border-subtle rounded-lg outline-none focus:border-accent text-text-primary placeholder:text-text-muted"
                autoFocus
              />
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-text-muted">
                  {draftIds.length} PDF{draftIds.length === 1 ? "" : "s"} checked below
                </span>
                <button
                  type="submit"
                  disabled={!newGroupName.trim() || draftIds.length < 2 || isSavingGroup}
                  className="px-2.5 py-1 rounded-lg bg-accent text-accent-fg text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {isSavingGroup ? "Saving..." : "Save Group"}
                </button>
              </div>
            </form>
          )}

          {documentGroups.length === 0 ? (
            <p className="text-[11px] text-text-muted py-1">
              No saved groups yet. Check 2+ PDFs below to create one.
            </p>
          ) : (
            <div className="space-y-1">
              {documentGroups.map((group) => {
                const isActive = activeGroupId === group.id;
                const count = (group.documentIds || []).length;
                return (
                  <div
                    key={group.id}
                    className={`group/grp flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border transition-colors ${
                      isActive
                        ? "bg-accent-soft border-accent/30 text-accent"
                        : "bg-surface-elevated/50 border-transparent hover:border-border-subtle hover:bg-surface-elevated text-text-primary"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectGroup?.(group);
                        onClose?.();
                      }}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Folder
                        size={13}
                        className={isActive ? "text-accent shrink-0" : "text-text-muted shrink-0"}
                      />
                      <span className="text-xs font-semibold truncate">
                        {group.name}
                      </span>
                      <span className="font-mono text-[10px] text-text-muted shrink-0">
                        ({count} PDFs)
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteGroup?.(group.id);
                      }}
                      className="opacity-0 group-hover/grp:opacity-100 p-1 text-text-muted hover:text-rose-500 rounded cursor-pointer transition-opacity"
                      title="Delete group"
                      aria-label="Delete group"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Section 2: Select Multiple PDFs */}
        <div className="space-y-2 pt-2 border-t border-border-subtle">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
              Select Multiple PDFs
            </span>
            {filteredDocs.length > 0 && (
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="text-[11px] font-semibold text-accent hover:opacity-85 cursor-pointer"
              >
                {allFilteredSelected ? "Clear All" : "Select All"}
              </button>
            )}
          </div>

          <div className="relative">
            <Search
              size={12}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter ready PDFs..."
              className="w-full pl-7 pr-2.5 py-1.5 text-xs bg-surface-elevated border border-border-subtle rounded-lg outline-none focus:border-accent text-text-primary placeholder:text-text-muted"
            />
          </div>

          {filteredDocs.length === 0 ? (
            <p className="text-[11px] text-text-muted py-2 text-center">
              No ready PDFs match your filter.
            </p>
          ) : (
            <div className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar pr-0.5">
              {filteredDocs.map((doc) => {
                const docId = String(doc.id || doc._id);
                const checked = draftIds.includes(docId);
                return (
                  <button
                    key={docId}
                    type="button"
                    onClick={() => toggleDoc(docId)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      checked
                        ? "bg-accent-soft/70 border-accent/30 text-text-primary"
                        : "bg-transparent border-transparent hover:bg-surface-elevated text-text-secondary"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? "bg-accent border-accent text-accent-fg"
                          : "border-border-subtle bg-surface"
                      }`}
                    >
                      {checked && <Check size={10} strokeWidth={3} />}
                    </span>
                    <FileText
                      size={13}
                      className={checked ? "text-accent shrink-0" : "text-text-muted shrink-0"}
                    />
                    <span className="text-xs font-medium truncate flex-1">
                      {doc.name || doc.title}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer Apply Button */}
      <div className="p-2.5 border-t border-border-subtle bg-surface-elevated/40">
        <button
          type="button"
          onClick={handleApply}
          disabled={draftIds.length === 0}
          className="w-full py-2 px-3 rounded-xl bg-accent text-accent-fg text-xs font-semibold disabled:opacity-35 cursor-pointer hover:opacity-95 active:scale-[0.99] transition-all"
        >
          {draftIds.length > 1
            ? `Ask across ${draftIds.length} PDFs`
            : draftIds.length === 1
            ? "Use Selected PDF"
            : "Select at least 1 PDF"}
        </button>
      </div>
    </div>
  );
}
