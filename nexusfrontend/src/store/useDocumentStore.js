"use client";

import { create } from "zustand";
import { toast } from "react-hot-toast";
import { documentsApi } from "@/services/documentsApi";
import { triggerNexoReaction } from "@/lib/nexoEvents";
import { formatDocument, createInitialDocument } from "@/types/schemas";
import { normalizeMathGlyphs } from "@/utils/chatUtils";
import { useUiStore } from "./useUiStore";
import { useAuth } from "./authStore";

/**
 * Domain store for Document Vault operations
 */
let pollerTimeout = null;
let currentDelay = 2000;
let pollAttempts = 0;
const MAX_POLL_ATTEMPTS = 40;
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10MB
const uploadQueue = [];
let isQueueProcessing = false;
const fetchedSuggestionsCache = new Set();

const isTransientUploadError = (error) => {
  if (!error) return false;
  if (error.code === "ECONNABORTED" || error.code === "ERR_NETWORK") return true;
  if (!error.response) return true;
  const status = error.response.status;
  return status === 408 || status === 429 || status >= 500;
};

const extractServerUploadError = (error) =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  error?.userFriendlyMessage ||
  error?.message ||
  "Upload failed";

const LOCAL_GROUPS_KEY = "nn_doc_groups_v1";

const extractArrayPayload = (payload, keys = []) => {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  if (Array.isArray(payload.data)) return payload.data;
  if (payload.data && typeof payload.data === "object") {
    for (const key of keys) {
      if (Array.isArray(payload.data[key])) return payload.data[key];
    }
    if (Array.isArray(payload.data.data)) return payload.data.data;
  }
  return [];
};

const readLocalGroups = () => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_GROUPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalGroups = (groups) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_GROUPS_KEY, JSON.stringify(groups));
  } catch {
    // ignore storage quota errors
  }
};

const normalizeGroup = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || raw._id || `grp_${Date.now()}`);
  const name = String(raw.name || raw.title || "Untitled Group").trim();
  const rawIds = Array.isArray(raw.documentIds)
    ? raw.documentIds
    : Array.isArray(raw.documents)
    ? raw.documents.map((d) => (typeof d === "string" ? d : d?.id || d?._id))
    : [];
  const documentIds = Array.from(new Set(rawIds.filter(Boolean).map(String)));
  return { id, name, documentIds };
};

export const useDocumentStore = create((set, get) => ({
  documents: [],
  selectedDocument: null,
  selectedDocumentIds: [],
  documentGroups: [],
  activeGroupId: null,
  isLoadingGroups: false,
  isUploading: false,
  uploadProgress: 0,
  isLoading: false,

  // Direct Setters
  setDocuments: (documents) => set({ documents }),
  setIsUploading: (isUploading) => set({ isUploading }),
  setUploadProgress: (uploadProgress) => set({ uploadProgress }),
  setSelectedDocument: (selectedDocument) =>
    set({
      selectedDocument,
      selectedDocumentIds: selectedDocument
        ? [String(selectedDocument.id || selectedDocument._id)]
        : [],
      activeGroupId: null,
    }),

  // Polling management for background vector indexing (4s cadence for first 60s, then 15s)
  triggerPolling: () => {
    if (useAuth.getState().authStatus !== "authenticated") return;
    if (pollerTimeout) return;
    currentDelay = 4000;
    pollAttempts = 0;

    const checkAndPoll = async () => {
      if (useAuth.getState().authStatus !== "authenticated") {
        get().stopPolling();
        return;
      }
      const docs = get().documents;
      const hasProcessing = docs.some(
        (d) => d.status === "processing" || d.status === "pending" || d.status === "chunking"
      );

      if (!hasProcessing || pollAttempts >= MAX_POLL_ATTEMPTS) {
        currentDelay = 4000;
        pollAttempts = 0;
        pollerTimeout = null;
        return;
      }

      pollAttempts += 1;

      try {
        await get().fetchDocuments({ silent: true });
      } catch (err) {
        console.warn("[useDocumentStore] Ingestion status check error:", err.message);
      }

      const updatedDocs = get().documents;
      const stillProcessing = updatedDocs.some(
        (d) => d.status === "processing" || d.status === "pending" || d.status === "chunking"
      );

      if (stillProcessing && pollAttempts < MAX_POLL_ATTEMPTS) {
        // Poll every 4s for the first 60s (15 attempts), then back off to 15s
        currentDelay = pollAttempts < 15 ? 4000 : 15000;
        pollerTimeout = setTimeout(checkAndPoll, currentDelay);
      } else {
        currentDelay = 4000;
        pollAttempts = 0;
        pollerTimeout = null;
        set({ isUploading: false, uploadProgress: 0 });
      }
    };

    pollerTimeout = setTimeout(checkAndPoll, currentDelay);
  },

  stopPolling: () => {
    if (pollerTimeout) {
      clearTimeout(pollerTimeout);
      pollerTimeout = null;
      currentDelay = 4000;
      pollAttempts = 0;
    }
  },

  // 1. Fetch Documents from Vault
  fetchDocuments: async (options = {}) => {
    if (useAuth.getState().authStatus !== "authenticated") {
      set({ isLoading: false });
      return [];
    }
    try {
      if (!options.silent) set({ isLoading: true });
      const data = await documentsApi.fetchDocuments();
      const docsArray = extractArrayPayload(data, ["documents", "items", "results"]);
      const mapped = docsArray.map((doc) => formatDocument(doc));

      set((state) => {
        if (useUiStore.getState().isTutorialActive) {
          return { isLoading: false };
        }
        // Preserve in-flight local uploading placeholders so background uploads survive refreshes/polling
        const activeUploading = (state.documents || []).filter(
          (d) =>
            d.status === "uploading" &&
            !mapped.some((m) => String(m.id || m._id) === String(d.id || d._id))
        );
        return {
          documents: [...activeUploading, ...mapped],
          isLoading: false,
        };
      });

      const hasProcessing = mapped.some(
        (d) => d.status === "processing" || d.status === "pending" || d.status === "chunking"
      );

      if (hasProcessing) {
        get().triggerPolling();
      } else if (get().isUploading && get().uploadProgress >= 100) {
        setTimeout(() => {
          set({ isUploading: false, uploadProgress: 0 });
        }, 1500);
      }

      return mapped;
    } catch (error) {
      set({ isLoading: false });
      if (!options.silent) {
        toast.error(error.userFriendlyMessage || error.message || "Failed to load document vault.");
      }
      return [];
    }
  },

  // 2. Sequential Upload Queue (concurrency = 1) with automatic 1.5s transient retry
  uploadDocuments: async (filesInput) => {
    const rawFiles = Array.isArray(filesInput) ? filesInput : [filesInput];
    const validEntries = [];

    for (const file of rawFiles) {
      if (!file) continue;

      if (file.size === 0) {
        toast.error(`"${file.name || "File"}" is empty (0 bytes) and cannot be ingested.`);
        continue;
      }

      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf) {
        toast.error(`"${file.name}": Invalid file format. Only PDF documents are supported.`);
        continue;
      }

      if (file.size > MAX_PDF_BYTES) {
        toast.error(`"${file.name}" exceeds maximum allowed size (10MB).`);
        continue;
      }

      const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const placeholder = createInitialDocument({
        id: tempId,
        name: file.name,
        title: file.name,
        size: `${(file.size / 1024 / 1024).toFixed(1)}MB`,
        pages: 0,
        status: "uploading",
        uploadProgress: 0,
        errorMessage: "",
      });

      validEntries.push({ file, tempId, placeholder });
    }

    if (validEntries.length === 0) return [];

    set((state) => ({
      documents: [...validEntries.map((e) => e.placeholder), ...state.documents],
      isUploading: true,
    }));

    uploadQueue.push(...validEntries.map(({ file, tempId }) => ({ file, tempId })));

    if (isQueueProcessing) {
      return [];
    }

    isQueueProcessing = true;
    const results = [];

    try {
      while (uploadQueue.length > 0) {
        const { file, tempId } = uploadQueue.shift();

        const attemptUpload = async () =>
          documentsApi.uploadDocument(file, {
            timeout: 120000,
            onUploadProgress: (progressEvent) => {
              if (progressEvent.total) {
                const percent = Math.min(
                  Math.round((progressEvent.loaded * 100) / progressEvent.total),
                  95
                );
                set((state) => ({
                  uploadProgress: percent,
                  documents: state.documents.map((doc) =>
                    doc.id === tempId ? { ...doc, uploadProgress: percent } : doc
                  ),
                }));
              }
            },
          });

        try {
          let payload;
          try {
            payload = await attemptUpload();
          } catch (firstErr) {
            if (isTransientUploadError(firstErr)) {
              await new Promise((resolve) => setTimeout(resolve, 1500));
              payload = await attemptUpload();
            } else {
              throw firstErr;
            }
          }

          const uploadedDoc = payload.document || payload;
          const formattedDoc = formatDocument(uploadedDoc);

          set((state) => ({
            documents: state.documents.map((doc) =>
              doc.id === tempId ? { ...doc, ...formattedDoc, uploadProgress: 100 } : doc
            ),
            uploadProgress: 100,
          }));

          if (formattedDoc.status === "ready") {
            toast.success(`"${formattedDoc.name}" indexed successfully!`);
            triggerNexoReaction({
              mood: "celebrating",
              message: "Indexed & chunked locally! Try clicking Structure Tree.",
              targetSelector: '[data-nexo-target="structure-tree"]',
            });
          } else {
            get().triggerPolling();
          }

          results.push(formattedDoc);
        } catch (error) {
          const serverMessage = extractServerUploadError(error);
          set((state) => ({
            documents: state.documents.map((doc) =>
              doc.id === tempId
                ? {
                    ...doc,
                    status: "failed",
                    uploadProgress: 0,
                    errorMessage: serverMessage,
                  }
                : doc
            ),
          }));
          toast.error(`${file.name}: ${serverMessage}`);
        }
      }
    } finally {
      isQueueProcessing = false;
      set({ isUploading: false, uploadProgress: 0 });
    }

    return results;
  },

  // Single-file upload wrapper (accepts change event or File directly)
  handleFileUpload: async (eOrFile) => {
    const files = eOrFile?.target?.files
      ? Array.from(eOrFile.target.files)
      : eOrFile
      ? [eOrFile]
      : [];
    if (files.length === 0) return null;
    const uploaded = await get().uploadDocuments(files);
    return uploaded[0] || null;
  },

  // 3. Delete Document
  handleDeleteDoc: async (id) => {
    try {
      await documentsApi.deleteDocument(id);
      const { documents, selectedDocument, selectedDocumentIds } = get();
      const targetId = String(id);

      const nextSelectedIds = (selectedDocumentIds || []).filter(
        (docId) => String(docId) !== targetId
      );
      const nextDocs = documents.filter(
        (doc) => String(doc.id || doc._id) !== targetId
      );
      const wasPrimaryDeleted =
        String(selectedDocument?.id || selectedDocument?._id || "") === targetId;

      set({
        documents: nextDocs,
        selectedDocumentIds: nextSelectedIds,
        selectedDocument: wasPrimaryDeleted
          ? nextDocs.find((d) => nextSelectedIds.includes(String(d.id || d._id))) || null
          : selectedDocument,
      });

      toast.success("Document removed from vault.");
      return true;
    } catch (error) {
      toast.error(error.userFriendlyMessage || error.message || "Failed to remove document");
      return false;
    }
  },

  // 4. Select Document with Verification
  selectDocument: async (doc) => {
    if (!doc) {
      set({ selectedDocument: null, selectedDocumentIds: [], activeGroupId: null });
      return false;
    }

    if (doc.status !== "ready") {
      toast.error(`Document is not ready: status is "${doc.status}"`);
      return false;
    }

    const docId = String(doc.id || doc._id);
    set({
      selectedDocument: doc,
      selectedDocumentIds: [docId],
      activeGroupId: null,
    });
    return true;
  },

  // 4b. Multi-PDF Selection & Saved Document Groups
  selectMultipleDocuments: (docIds, groupId = null) => {
    const readyDocs = get().documents.filter((d) => d.status === "ready");
    const idSet = new Set((docIds || []).map(String));
    const matched = readyDocs.filter((d) => idSet.has(String(d.id || d._id)));
    const validIds = matched.map((d) => String(d.id || d._id));

    set({
      selectedDocumentIds: validIds,
      selectedDocument: matched[0] || null,
      activeGroupId: groupId || null,
    });
    return validIds;
  },

  selectDocumentGroup: (group) => {
    if (!group) return [];
    const groupId = String(group.id || group._id);
    return get().selectMultipleDocuments(group.documentIds || [], groupId);
  },

  fetchDocumentGroups: async () => {
    if (useAuth.getState().authStatus !== "authenticated") {
      set({ isLoadingGroups: false });
      return [];
    }
    set({ isLoadingGroups: true });
    try {
      const res = await documentsApi.fetchDocumentGroups();
      const rawGroups = extractArrayPayload(res, ["groups", "documentGroups", "items"]);
      const normalized = rawGroups.map(normalizeGroup).filter(Boolean);
      writeLocalGroups(normalized);
      set({ documentGroups: normalized, isLoadingGroups: false });
      return normalized;
    } catch {
      const fallback = readLocalGroups();
      set({ documentGroups: fallback, isLoadingGroups: false });
      return fallback;
    }
  },

  createDocumentGroup: async (name, documentIds) => {
    const trimmedName = String(name || "").trim();
    const cleanIds = Array.from(new Set((documentIds || []).filter(Boolean).map(String)));
    if (!trimmedName) {
      toast.error("Please enter a group name.");
      return null;
    }
    if (cleanIds.length < 2) {
      toast.error("Select at least 2 ready PDFs to create a group.");
      return null;
    }

    try {
      const res = await documentsApi.createDocumentGroup({
        name: trimmedName,
        documentIds: cleanIds,
      });
      const created = normalizeGroup(res?.group || res) || {
        id: `grp_${Date.now()}`,
        name: trimmedName,
        documentIds: cleanIds,
      };
      set((state) => {
        const nextGroups = [created, ...state.documentGroups];
        writeLocalGroups(nextGroups);
        return { documentGroups: nextGroups };
      });
      get().selectDocumentGroup(created);
      toast.success(`Group "${created.name}" created!`);
      return created;
    } catch (error) {
      if (error?.response?.status === 404 || !error?.response) {
        const localGroup = {
          id: `grp_${Date.now()}`,
          name: trimmedName,
          documentIds: cleanIds,
        };
        set((state) => {
          const nextGroups = [localGroup, ...state.documentGroups];
          writeLocalGroups(nextGroups);
          return { documentGroups: nextGroups };
        });
        get().selectDocumentGroup(localGroup);
        toast.success(`Group "${localGroup.name}" saved!`);
        return localGroup;
      }
      toast.error(error?.userFriendlyMessage || error?.message || "Failed to create group");
      return null;
    }
  },

  deleteDocumentGroup: async (groupId) => {
    const targetId = String(groupId);
    try {
      await documentsApi.deleteDocumentGroup(targetId);
    } catch (error) {
      if (error?.response?.status && error.response.status !== 404) {
        toast.error(error?.userFriendlyMessage || error?.message || "Failed to delete group");
        return false;
      }
    }
    set((state) => {
      const nextGroups = state.documentGroups.filter((g) => String(g.id) !== targetId);
      writeLocalGroups(nextGroups);
      return {
        documentGroups: nextGroups,
        activeGroupId: state.activeGroupId === targetId ? null : state.activeGroupId,
      };
    });
    toast.success("Group removed.");
    return true;
  },

  // 5. Expand Vector Tier for large documents
  expandVectorTier: async (id) => {
    try {
      const res = await documentsApi.expandVectorTier(id);
      const updatedDoc = res.document || res;
      const formattedDoc = formatDocument(updatedDoc);

      set((state) => ({
        documents: state.documents.map((doc) =>
          doc.id === id || doc._id === id ? { ...doc, ...formattedDoc } : doc
        ),
        selectedDocument:
          state.selectedDocument &&
          (state.selectedDocument.id === id || state.selectedDocument._id === id)
            ? { ...state.selectedDocument, ...formattedDoc }
            : state.selectedDocument,
      }));

      toast.success(
        res.message ||
          `Vector coverage expanded to ${formattedDoc.vectorTier || "next tier"}`
      );
      return formattedDoc;
    } catch (error) {
      toast.error(error.userFriendlyMessage || error.message || "Failed to expand vector tier");
      return null;
    }
  },

  // 6. Fetch & refresh document-specific suggested questions when a document is opened
  fetchSuggestedQuestions: async (id, force = false) => {
    const docId = id ? String(id) : "";
    if (!docId) return null;
    if (!force && fetchedSuggestionsCache.has(docId)) return null;
    fetchedSuggestionsCache.add(docId);

    try {
      const res = await documentsApi.fetchDocumentSuggestions(docId);
      const rawQuestions = Array.isArray(res?.suggestedQuestions)
        ? res.suggestedQuestions
        : Array.isArray(res?.suggestions)
        ? res.suggestions
        : Array.isArray(res?.questions)
        ? res.questions
        : Array.isArray(res)
        ? res
        : [];
      const questions = rawQuestions
        .map((q) => normalizeMathGlyphs(String(q || "")).trim())
        .filter(Boolean);

      if (questions.length > 0) {
        set((state) => ({
          documents: state.documents.map((doc) =>
            String(doc.id || doc._id) === docId
              ? { ...doc, suggestedQuestions: questions }
              : doc
          ),
          selectedDocument:
            state.selectedDocument &&
            String(state.selectedDocument.id || state.selectedDocument._id) === docId
              ? { ...state.selectedDocument, suggestedQuestions: questions }
              : state.selectedDocument,
        }));
      }
      return questions;
    } catch {
      fetchedSuggestionsCache.delete(docId);
      // Non-fatal; keep fallback sampleQuestions if backend endpoint is unavailable
      return [];
    }
  },
}));

export default useDocumentStore;
