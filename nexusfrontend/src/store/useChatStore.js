"use client";

import { create } from "zustand";
import { toast } from "react-hot-toast";
import { chatApi } from "@/services/chatApi";
import { useDocumentStore } from "./useDocumentStore";
import { useAuth } from "./authStore";
import { useOverviewStore } from "./useOverviewStore";
import { useSettingsStore } from "./useSettingsStore";
import { triggerNexoReaction } from "@/lib/nexoEvents";
import {
  formatMessage,
  formatConversation,
  createInitialMessage,
  createInitialConversation,
} from "@/types/schemas";

/**
 * Summarize a user prompt into a clean 4-5 word conversation title
 * @param {string} prompt
 * @returns {string}
 */
function summarizePromptTitle(prompt) {
  const cleaned = String(prompt || "")
    .replace(/[`*_#>\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "New Conversation";
  const words = cleaned.split(" ").slice(0, 5);
  let title = words.join(" ").replace(/[.,;:!?-]+$/, "");
  if (cleaned.split(" ").length > 5) {
    title += "...";
  }
  return title.charAt(0).toUpperCase() + title.slice(1);
}

const isDefaultConversationTitle = (title) => {
  const normalized = String(title || "").trim().toLowerCase();
  return !normalized || normalized === "new conversation" || normalized === "new chat";
};

const extractSourceMetadata = (payload) => {
  if (!payload || typeof payload !== "object") return {};
  const meta = {};
  if (typeof payload.sourceType === "string") {
    meta.sourceType = payload.sourceType;
  }
  if (typeof payload.canWebFallback === "boolean") {
    meta.canWebFallback = payload.canWebFallback;
  }
  if (typeof payload.fallbackQuery === "string") {
    meta.fallbackQuery = payload.fallbackQuery;
  }
  if (typeof payload.linkedWebConversationId === "string") {
    meta.linkedWebConversationId = payload.linkedWebConversationId;
  }
  if (Array.isArray(payload.webCitations)) {
    meta.webCitations = payload.webCitations.map((c, idx) => ({
      index: c?.index ?? idx + 1,
      title: c?.title || "External Source",
      url: c?.url || "",
      snippet: c?.snippet || "",
    }));
  }
  return meta;
};

/**
 * Domain store for Chat, Conversations, and Neural Citations
 */
export const useChatStore = create((set, get) => ({
  messages: [],
  conversationsList: [],
  conversations: [], // Alias for conversationsList
  webConversations: [],
  workspaceMode: "pdf", // "pdf" | "web"
  activeConversationId: null,
  conversationId: null, // Alias for activeConversationId
  pendingPrompt: null,
  isProcessing: false,
  isStreaming: false,
  streamingMessageId: null,
  abortController: null,
  quotaExhaustedInfo: null,
  clearQuotaExhausted: () => set({ quotaExhaustedInfo: null }),

  // Direct Setters
  setMessages: (messages) => set({ messages }),
  setIsProcessing: (isProcessing) => set({ isProcessing }),
  setIsStreaming: (isStreaming) => set({ isStreaming }),
  setStreamingMessageId: (streamingMessageId) => set({ streamingMessageId }),
  setActiveConversationId: (id) =>
    set({ activeConversationId: id, conversationId: id }),
  setWorkspaceMode: (workspaceMode) => set({ workspaceMode }),
  setPendingPrompt: (pendingPrompt) => set({ pendingPrompt }),

  clearMessages: () => set({ messages: [] }),

  markMessageDone: (messageId) =>
    set((state) => ({
      messages: state.messages.map((msg) =>
        msg.id === messageId ? { ...msg, status: "done", isStreaming: false } : msg
      ),
    })),

  renameConversationLocal: (conversationId, newTitle) => {
    const trimmed = String(newTitle || "").trim();
    if (!conversationId || !trimmed) return;
    set((state) => {
      const updateList = (list) =>
        list.map((c) =>
          c._id === conversationId || c.id === conversationId
            ? { ...c, title: trimmed }
            : c
        );
      const updated = updateList(state.conversationsList);
      return {
        conversationsList: updated,
        conversations: updated,
        webConversations: updateList(state.webConversations),
      };
    });
  },

  resetChatState: () => {
    const controller = get().abortController;
    if (controller) {
      controller.abort();
    }
    set({
      messages: [],
      conversationId: null,
      activeConversationId: null,
      conversations: [],
      conversationsList: [],
      webConversations: [],
      workspaceMode: "pdf",
      abortController: null,
      isProcessing: false,
      isStreaming: false,
      streamingMessageId: null,
    });
  },

  // 1. Cancel in-flight generation / Stop streaming
  cancelGeneration: () => {
    const controller = get().abortController;
    if (controller) {
      controller.abort();
      set({
        abortController: null,
        isProcessing: false,
        isStreaming: false,
        streamingMessageId: null,
      });
      toast.success("Generation stopped.");
    }
  },

  stopStreaming: () => get().cancelGeneration(),

  // 2. Send Chat Message
  sendMessage: async (text, documentId = null, options = {}) => {
    if (!text || !text.trim()) return;

    const {
      searchMode: requestedSearchMode,
      conversationType: requestedConvType,
      originMessageId,
      conversationId: explicitConversationId,
    } = options || {};

    const isWebMode =
      requestedConvType === "web" ||
      requestedSearchMode === "web_fallback" ||
      requestedSearchMode === "web" ||
      get().workspaceMode === "web";

    const searchMode = requestedSearchMode || (isWebMode ? "web" : "pdf");
    const conversationType = requestedConvType || (isWebMode ? "web" : "pdf");

    const docStore = useDocumentStore.getState();
    const selectedIds = Array.isArray(docStore.selectedDocumentIds)
      ? docStore.selectedDocumentIds.filter(Boolean)
      : [];
    const targetDocId = isWebMode
      ? null
      : documentId ||
        docStore.selectedDocument?.id ||
        docStore.selectedDocument?._id ||
        selectedIds[0];

    if (!isWebMode && !targetDocId) {
      toast.error("Please select a document first.");
      return;
    }

    const activeGroupId = isWebMode ? null : docStore.activeGroupId || null;
    const effectiveDocIds = isWebMode
      ? []
      : selectedIds.length > 0
      ? selectedIds
      : [String(targetDocId)];

    let currentConvId =
      explicitConversationId ||
      get().activeConversationId ||
      get().conversationId;

    if (!currentConvId) {
      const newSession = isWebMode
        ? await get().createWebSession(summarizePromptTitle(text))
        : await get().createChatSession(targetDocId);
      currentConvId = newSession?.id || newSession?._id;
      if (!currentConvId) {
        toast.error("Could not establish a chat session.");
        return;
      }
    }

    if (get().abortController) {
      get().abortController.abort();
    }

    const userMsgId = `user_${Date.now()}`;
    const assistantMsgId = `assistant_${Date.now() + 1}`;

    const userMsg = createInitialMessage({
      id: userMsgId,
      role: "user",
      content: text,
      status: "done",
      createdAt: new Date().toISOString(),
    });

    const assistantPlaceholder = createInitialMessage({
      id: assistantMsgId,
      role: "assistant",
      content: "",
      citations: [],
      sourceType: isWebMode ? "web" : "pdf",
      canWebFallback: false,
      fallbackQuery: "",
      webCitations: [],
      status: "thinking",
      isStreaming: true,
      createdAt: new Date().toISOString(),
    });

    set((state) => ({
      messages: [...state.messages, userMsg, assistantPlaceholder],
      isProcessing: true,
      isStreaming: true,
      streamingMessageId: assistantMsgId,
    }));

    const controller = new AbortController();
    set({ abortController: controller });

    try {
      let accumulatedContent = "";
      let accumulatedCitations = [];
      let receivedServerTitle = false;
      let sourceMeta = {
        sourceType: isWebMode ? "web" : "pdf",
        canWebFallback: false,
        fallbackQuery: "",
        webCitations: [],
      };

      await chatApi.streamChatMessage({
        message: text,
        conversationId: currentConvId,
        documentId: targetDocId,
        documentIds: effectiveDocIds,
        groupId: activeGroupId,
        searchMode,
        conversationType,
        originMessageId,
        signal: controller.signal,
        onMeta: (meta) => {
          if (meta.conversationId && meta.conversationId !== currentConvId) {
            currentConvId = meta.conversationId;
            set({ activeConversationId: meta.conversationId, conversationId: meta.conversationId });
          }
          if (meta.title || meta.conversationTitle) {
            receivedServerTitle = true;
            get().renameConversationLocal(currentConvId, meta.title || meta.conversationTitle);
          }
          const extracted = extractSourceMetadata(meta);
          if (Object.keys(extracted).length > 0) {
            sourceMeta = { ...sourceMeta, ...extracted };
            set((state) => ({
              messages: state.messages.map((msg) =>
                msg.id === assistantMsgId ? { ...msg, ...sourceMeta } : msg
              ),
            }));
          }
        },
        onTitleUpdated: (newTitle) => {
          if (newTitle) {
            receivedServerTitle = true;
            get().renameConversationLocal(currentConvId, newTitle);
          }
        },
        onCitations: (citations) => {
          accumulatedCitations = citations.map((c) => ({
            documentId: c.documentId || targetDocId || "",
            fileName: c.fileName || c.documentName || "Document.pdf",
            documentName: c.documentName || c.fileName || "Document.pdf",
            pageNumber: c.pageNumber || 1,
            textSnippet: c.textSnippet || c.snippet || "",
            snippet: c.snippet || c.textSnippet || "",
            similarityScore: c.similarityScore || c.score || 0,
          }));
          set((state) => ({
            messages: state.messages.map((msg) =>
              msg.id === assistantMsgId
                ? { ...msg, citations: accumulatedCitations }
                : msg
            ),
          }));
        },
        onToken: (_token, fullText) => {
          accumulatedContent = fullText;
          set((state) => ({
            messages: state.messages.map((msg) =>
              msg.id === assistantMsgId
                ? {
                    ...msg,
                    content: fullText,
                    status: fullText ? "typing" : msg.status,
                  }
                : msg
            ),
          }));
        },
        onCitationsVerified: (citations, verifiedMsgId) => {
          if (citations && citations.length > 0) {
            accumulatedCitations = citations.map((c) => ({
              documentId: c.documentId || targetDocId || "",
              fileName: c.fileName || c.documentName || "Document.pdf",
              documentName: c.documentName || c.fileName || "Document.pdf",
              pageNumber: c.pageNumber || 1,
              textSnippet: c.textSnippet || c.snippet || "",
              snippet: c.snippet || c.textSnippet || "",
              similarityScore: c.similarityScore || c.score || 0,
            }));
            set((state) => ({
              messages: state.messages.map((msg) =>
                msg.id === assistantMsgId || (verifiedMsgId && msg.id === verifiedMsgId)
                  ? {
                      ...msg,
                      citations: accumulatedCitations,
                      ...(verifiedMsgId ? { serverId: verifiedMsgId } : {}),
                    }
                  : msg
              ),
            }));
          }
        },
        onDone: (donePayload) => {
          if (donePayload?.quota) {
            useAuth.getState().updateQuota(donePayload.quota);
          }
          if (donePayload?.byok) {
            useAuth.getState().updateByok?.(donePayload.byok);
            useOverviewStore.getState().updateOverviewByok?.(donePayload.byok);
            useSettingsStore.setState((s) => ({
              byokStats: {
                ...s.byokStats,
                requestsCount: Number(donePayload.byok.totalRequests ?? donePayload.byok.requestsCount ?? s.byokStats?.requestsCount ?? 0),
                tokensUsed: Number(donePayload.byok.totalTokens ?? donePayload.byok.tokensUsed ?? s.byokStats?.tokensUsed ?? 0),
                usage5h: Number(donePayload.byok.tokens5h ?? donePayload.byok.usage5h ?? s.byokStats?.usage5h ?? 0),
                usage24h: Number(donePayload.byok.tokens24h ?? donePayload.byok.usage24h ?? s.byokStats?.usage24h ?? 0),
                usage7d: Number(donePayload.byok.tokens7d ?? donePayload.byok.usage7d ?? s.byokStats?.usage7d ?? 0),
                rateLimit: donePayload.byok.rateLimit !== undefined ? donePayload.byok.rateLimit : s.byokStats?.rateLimit ?? null,
              },
            }));
          }
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("nexus:overview-refresh"));
          }
          if (donePayload?.title || donePayload?.conversationTitle) {
            receivedServerTitle = true;
            get().renameConversationLocal(
              currentConvId,
              donePayload.title || donePayload.conversationTitle
            );
          }
          const extracted = extractSourceMetadata(donePayload);
          if (Object.keys(extracted).length > 0) {
            sourceMeta = { ...sourceMeta, ...extracted };
          }
          set((state) => ({
            isStreaming: false,
            streamingMessageId: null,
            messages: state.messages.map((msg) =>
              msg.id === assistantMsgId
                ? {
                    ...msg,
                    ...sourceMeta,
                    isStreaming: false,
                    status: msg.content ? (msg.status === "done" ? "done" : "typing") : "done",
                  }
                : msg
            ),
          }));
        },
        onComplete: (fullText, metaPayload) => {
          accumulatedContent = fullText || accumulatedContent;
          if (metaPayload?.quota) {
            useAuth.getState().updateQuota(metaPayload.quota);
          }
          if (metaPayload?.byok) {
            useAuth.getState().updateByok?.(metaPayload.byok);
            useOverviewStore.getState().updateOverviewByok?.(metaPayload.byok);
            useSettingsStore.setState((s) => ({
              byokStats: {
                ...s.byokStats,
                requestsCount: Number(metaPayload.byok.totalRequests ?? metaPayload.byok.requestsCount ?? s.byokStats?.requestsCount ?? 0),
                tokensUsed: Number(metaPayload.byok.totalTokens ?? metaPayload.byok.tokensUsed ?? s.byokStats?.tokensUsed ?? 0),
                usage5h: Number(metaPayload.byok.tokens5h ?? metaPayload.byok.usage5h ?? s.byokStats?.usage5h ?? 0),
                usage24h: Number(metaPayload.byok.tokens24h ?? metaPayload.byok.usage24h ?? s.byokStats?.usage24h ?? 0),
                usage7d: Number(metaPayload.byok.tokens7d ?? metaPayload.byok.usage7d ?? s.byokStats?.usage7d ?? 0),
                rateLimit: metaPayload.byok.rateLimit !== undefined ? metaPayload.byok.rateLimit : s.byokStats?.rateLimit ?? null,
              },
            }));
          }
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("nexus:overview-refresh"));
          }
          if (metaPayload?.title || metaPayload?.conversationTitle) {
            receivedServerTitle = true;
            get().renameConversationLocal(
              currentConvId,
              metaPayload.title || metaPayload.conversationTitle
            );
          }
          const extracted = extractSourceMetadata(metaPayload);
          if (Object.keys(extracted).length > 0) {
            sourceMeta = { ...sourceMeta, ...extracted };
          }
        },
      });

      set((state) => {
        const targetList = isWebMode ? state.webConversations : state.conversationsList;
        const currentConv = targetList.find(
          (c) => c._id === currentConvId || c.id === currentConvId
        );
        const shouldAutoRename =
          !receivedServerTitle &&
          currentConv &&
          isDefaultConversationTitle(currentConv.title);
        const fallbackTitle = shouldAutoRename
          ? summarizePromptTitle(text)
          : currentConv?.title;

        const updateThread = (list) =>
          list.map((c) =>
            c._id === currentConvId || c.id === currentConvId
              ? {
                  ...c,
                  ...(fallbackTitle ? { title: fallbackTitle } : {}),
                  lastMessage: text.slice(0, 50),
                  updatedAt: new Date().toISOString(),
                }
              : c
          );

        const updatedConversations = isWebMode
          ? state.conversationsList
          : updateThread(state.conversationsList);
        const updatedWebConversations = isWebMode
          ? updateThread(state.webConversations)
          : state.webConversations;

        return {
          messages: state.messages.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  ...sourceMeta,
                  content: accumulatedContent || msg.content || "Insight retrieved.",
                  citations: accumulatedCitations.length > 0 ? accumulatedCitations : msg.citations,
                  isStreaming: false,
                  status: msg.content || accumulatedContent ? (msg.status === "done" ? "done" : "typing") : "done",
                }
              : msg
          ),
          conversationsList: updatedConversations,
          conversations: updatedConversations,
          webConversations: updatedWebConversations,
          isStreaming: false,
          streamingMessageId: null,
        };
      });
      if (sourceMeta.canWebFallback || sourceMeta.sourceType === "pdf_empty") {
        triggerNexoReaction({
          mood: "idle",
          message: "Zero hallucinations—that topic isn't in your PDFs!",
        });
      }
    } catch (error) {
      if (error.name === "CanceledError" || error.name === "AbortError") {
        set((state) => ({
          messages: state.messages.filter((m) => m.id !== assistantMsgId),
          isStreaming: false,
          streamingMessageId: null,
        }));
      } else {
        const status = error?.response?.status;
        const errCode = error?.response?.data?.code || error?.code;
        const errMsg = error?.userFriendlyMessage || error?.message || "Request failed";
        const isQuotaErr =
          status === 429 ||
          errCode === "DAILY_TOKEN_LIMIT_REACHED" ||
          /DAILY_TOKEN_LIMIT_REACHED|daily.*token.*limit/i.test(errMsg);

        set((state) => ({
          ...(isQuotaErr
            ? {
                quotaExhaustedInfo: {
                  resetAt:
                    error?.response?.data?.quotaResetAt ||
                    error?.response?.data?.resetAt ||
                    null,
                  message: errMsg,
                },
              }
            : {}),
          messages: state.messages.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content: `Error: ${errMsg}`,
                  isStreaming: false,
                  status: "done",
                }
              : msg
          ),
          isStreaming: false,
          streamingMessageId: null,
        }));
        toast.error(error.userFriendlyMessage || error.message || "Failed to send message");
      }
    } finally {
      set({ isProcessing: false, isStreaming: false, streamingMessageId: null, abortController: null });
    }
  },

  // 2b. Opt-in Web Fallback Search for PDF-empty abstentions
  triggerWebFallback: async (messageId, query) => {
    const messages = get().messages || [];
    const targetIdx = messages.findIndex((m) => m.id === messageId);
    const targetMsg = targetIdx >= 0 ? messages[targetIdx] : null;

    let effectiveQuery = String(query || targetMsg?.fallbackQuery || "").trim();
    if (!effectiveQuery && targetIdx > 0) {
      for (let i = targetIdx - 1; i >= 0; i -= 1) {
        if (messages[i]?.role === "user" && messages[i]?.content?.trim()) {
          effectiveQuery = messages[i].content.trim();
          break;
        }
      }
    }

    if (!effectiveQuery) {
      toast.error("No search query available for web lookup.");
      return;
    }

    set((state) => ({
      messages: state.messages.map((msg) =>
        msg.id === messageId ? { ...msg, webFallbackTriggered: true } : msg
      ),
    }));

    try {
      await get().sendMessage(effectiveQuery, null, { searchMode: "web_fallback" });
    } catch (error) {
      set((state) => ({
        isProcessing: false,
        isStreaming: false,
        streamingMessageId: null,
        messages: state.messages.map((msg) =>
          msg.id === messageId ? { ...msg, webFallbackTriggered: false } : msg
        ),
      }));
      toast.error(error?.userFriendlyMessage || error?.message || "Web search failed");
    }
  },

  // 2c. Create a dedicated Web Research conversation
  createWebSession: async (title = "New Web Research", origin = null) => {
    set({ isProcessing: true });
    try {
      const payload = await chatApi.createConversation(null, title, {}, {
        conversationType: "web",
        ...(origin?.originConversationId ? { originConversationId: origin.originConversationId } : {}),
        ...(origin?.originDocumentId ? { originDocumentId: origin.originDocumentId } : {}),
        ...(origin?.originDocumentName ? { originDocumentName: origin.originDocumentName } : {}),
        ...(origin?.originConversationTitle ? { originConversationTitle: origin.originConversationTitle } : {}),
        ...(origin?.originMessageId ? { originMessageId: origin.originMessageId } : {}),
      });
      const rawConv = payload.conversation || payload.session || {
        _id: payload.conversationId,
        id: payload.conversationId,
        title,
        conversationType: "web",
        ...(origin || {}),
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };

      const newConv = formatConversation({ ...rawConv, conversationType: "web" });
      const newConvId = newConv.id || newConv._id;

      set((state) => {
        const filtered = state.webConversations.filter(
          (c) => c._id !== newConvId && c.id !== newConvId
        );
        return {
          workspaceMode: "web",
          activeConversationId: newConvId,
          conversationId: newConvId,
          webConversations: [newConv, ...filtered],
          messages: [],
          isProcessing: false,
        };
      });

      return newConv;
    } catch (error) {
      set({ isProcessing: false });
      toast.error(error.message || "Failed to start web research session");
      return null;
    }
  },

  // 2d. Load all Web Research conversations (?type=web)
  loadWebConversations: async (autoSelectFirst = false) => {
    try {
      const data = await chatApi.getConversations(null, {}, { type: "web" });
      const rawList = Array.isArray(data)
        ? data
        : data.conversations || data.sessions || [];
      const list = rawList.map((c) => formatConversation({ ...c, conversationType: "web" }));

      set({ webConversations: list });

      if (autoSelectFirst && list.length > 0) {
        const firstId = list[0].id || list[0]._id;
        await get().selectChatSession(firstId);
      } else if (autoSelectFirst && list.length === 0) {
        set({
          activeConversationId: null,
          conversationId: null,
          messages: [],
        });
      }
      return list;
    } catch (error) {
      toast.error(error.message || "Failed to load web research history");
      return [];
    }
  },

  // 2e. Branch from a PDF abstention message into a linked Web Research conversation
  branchToWebSearch: async ({
    originMessageId,
    query,
    originConversationId,
    originDocumentId,
    originDocumentName,
  }) => {
    const messages = get().messages || [];
    const targetIdx = messages.findIndex((m) => m.id === originMessageId);
    const targetMsg = targetIdx >= 0 ? messages[targetIdx] : null;

    let effectiveQuery = String(query || targetMsg?.fallbackQuery || "").trim();
    if (!effectiveQuery && targetIdx > 0) {
      for (let i = targetIdx - 1; i >= 0; i -= 1) {
        if (messages[i]?.role === "user" && messages[i]?.content?.trim()) {
          effectiveQuery = messages[i].content.trim();
          break;
        }
      }
    }

    if (!effectiveQuery) {
      toast.error("No search query available for web lookup.");
      return;
    }

    const activeConvId = originConversationId || get().activeConversationId || get().conversationId;
    const originConv = get().conversationsList.find(
      (c) => c.id === activeConvId || c._id === activeConvId
    );
    const originConversationTitle =
      originConv?.title && !isDefaultConversationTitle(originConv.title)
        ? originConv.title
        : summarizePromptTitle(effectiveQuery);

    set((state) => ({
      messages: state.messages.map((msg) =>
        msg.id === originMessageId ? { ...msg, webFallbackTriggered: true } : msg
      ),
    }));

    try {
      const newWebConv = await get().createWebSession(originConversationTitle, {
        originConversationId: activeConvId,
        originDocumentId,
        originDocumentName,
        originConversationTitle,
        originMessageId,
      });

      const newWebConvId = newWebConv?.id || newWebConv?._id;
      if (!newWebConvId) {
        set((state) => ({
          isProcessing: false,
          isStreaming: false,
          streamingMessageId: null,
          messages: state.messages.map((msg) =>
            msg.id === originMessageId ? { ...msg, webFallbackTriggered: false } : msg
          ),
        }));
        return;
      }

      await get().sendMessage(effectiveQuery, null, {
        searchMode: "web_fallback",
        conversationType: "web",
        originMessageId,
        conversationId: newWebConvId,
      });
    } catch (error) {
      set({
        isProcessing: false,
        isStreaming: false,
        streamingMessageId: null,
      });
      toast.error(error?.userFriendlyMessage || error?.message || "Failed to run web search");
    }
  },

  // 2f. Open an already-linked Web Research conversation from a PDF message
  openLinkedWebConversation: async (linkedWebConversationId) => {
    if (!linkedWebConversationId) return;
    set({ workspaceMode: "web" });
    if (get().webConversations.length === 0) {
      await get().loadWebConversations(false);
    }
    await get().selectChatSession(linkedWebConversationId);
  },

  // 2g. Jump back from a branched Web Research chat to its origin PDF chat
  backToOriginPdfChat: async (conv) => {
    if (!conv?.originConversationId) return;
    const docStore = useDocumentStore.getState();
    const targetDocId = conv.originDocumentId;
    if (targetDocId) {
      const targetDoc = (docStore.documents || []).find(
        (d) => (d.id || d._id) === targetDocId
      );
      if (targetDoc) {
        docStore.selectDocument(targetDoc);
      }
    }
    set({
      workspaceMode: "pdf",
      activeConversationId: conv.originConversationId,
      conversationId: conv.originConversationId,
    });
    if (targetDocId) {
      await get().loadUserChatThreads(targetDocId);
    }
    await get().selectChatSession(conv.originConversationId);
  },

  // 3. Create Chat Session
  createChatSession: async (documentId = null, title = "New Conversation") => {
    const targetDocId =
      documentId ||
      useDocumentStore.getState().selectedDocument?.id ||
      useDocumentStore.getState().selectedDocument?._id;

    if (!targetDocId || targetDocId === "undefined") {
      toast.error("Please select a document first to start a chat session.");
      return null;
    }

    set({ isProcessing: true });
    try {
      const payload = await chatApi.createConversation(targetDocId, title, {}, {
        documentIds: useDocumentStore.getState().selectedDocumentIds,
        groupId: useDocumentStore.getState().activeGroupId,
      });
      const rawConv = payload.conversation || payload.session || {
        _id: payload.conversationId,
        id: payload.conversationId,
        documentId: targetDocId,
        title,
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };

      const newConv = formatConversation(rawConv);
      const newConvId = newConv.id || newConv._id;

      set((state) => {
        const filteredList = state.conversationsList.filter(
          (c) => c._id !== newConvId && c.id !== newConvId
        );
        const updatedList = [newConv, ...filteredList];

        return {
          activeConversationId: newConvId,
          conversationId: newConvId,
          conversations: updatedList,
          conversationsList: updatedList,
          messages: [],
          isProcessing: false,
        };
      });

      toast.success("New chat initialized!");
      return newConv;
    } catch (error) {
      set({ isProcessing: false });
      toast.error(error.message || "Failed to start new chat");
      return null;
    }
  },

  // Aliases for compatibility
  createNewChatSession: async (documentId, title) =>
    get().createChatSession(documentId, title),
  createSession: async (documentId, title) =>
    get().createChatSession(documentId, title),

  // 4. Load Conversation Threads for Document
  loadUserChatThreads: async (documentId = null) => {
    try {
      const targetDocId =
        documentId ||
        useDocumentStore.getState().selectedDocument?.id ||
        useDocumentStore.getState().selectedDocument?._id;

      const data = await chatApi.getConversations(targetDocId);
      const rawList = Array.isArray(data)
        ? data
        : data.conversations || data.sessions || [];
      const list = rawList.map((c) => formatConversation(c));

      set({
        conversationsList: list,
        conversations: list,
      });

      if (list.length > 0 && !get().activeConversationId) {
        const firstThreadId = list[0].id || list[0]._id;
        await get().selectChatSession(firstThreadId);
      } else if (list.length === 0) {
        set({
          activeConversationId: null,
          conversationId: null,
          messages: [],
        });
      }
      return list;
    } catch (error) {
      toast.error(error.message || "Failed to load chat history");
      return [];
    }
  },

  // 5. Select and Load Specific Conversation Messages
  selectChatSession: async (conversationId) => {
    if (!conversationId) return;

    set({
      activeConversationId: conversationId,
      conversationId: conversationId,
      messages: [],
      isProcessing: true,
    });

    try {
      const data = await chatApi.getMessages(conversationId);
      const rawMessages = Array.isArray(data) ? data : data.messages || [];
      const mapped = rawMessages.map((msg) => formatMessage(msg));

      mapped.sort(
        (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
      );

      set({
        messages: mapped,
        isProcessing: false,
      });
    } catch (error) {
      set({ isProcessing: false });
      toast.error(error.message || "Failed to load message history");
    }
  },

  // Aliases for compatibility
  loadSessionMessages: async (conversationId) =>
    get().selectChatSession(conversationId),
  loadConversationMessages: async (conversationId) =>
    get().selectChatSession(conversationId),

  // 6. Delete Chat Session
  deleteChatSession: async (conversationId, documentId = null) => {
    try {
      await chatApi.deleteConversation(conversationId);
      const activeId = get().activeConversationId;

      if (activeId === conversationId) {
        set({
          activeConversationId: null,
          conversationId: null,
          messages: [],
        });
      }

      if (documentId) {
        await get().loadUserChatThreads(documentId);
      } else {
        set((state) => {
          const updated = state.conversationsList.filter(
            (c) => c.id !== conversationId && c._id !== conversationId
          );
          const updatedWeb = state.webConversations.filter(
            (c) => c.id !== conversationId && c._id !== conversationId
          );
          return {
            conversationsList: updated,
            conversations: updated,
            webConversations: updatedWeb,
          };
        });
      }

      toast.success("Chat deleted successfully");
      return true;
    } catch (error) {
      toast.error(error.message || "Failed to delete chat session");
      return false;
    }
  },

  // 7. Edit Message
  editMessagePrompt: async (messageId, newContent, documentId = null) => {
    try {
      set({ isProcessing: true });
      await chatApi.editMessage(messageId, newContent);

      const activeId = get().activeConversationId;
      if (activeId) {
        await get().selectChatSession(activeId);
      }

      if (documentId) {
        await get().loadUserChatThreads(documentId);
      }

      set({ isProcessing: false });
      toast.success("Message updated!");
      return true;
    } catch (error) {
      set({ isProcessing: false });
      toast.error(error.message || "Failed to edit chat message");
      return false;
    }
  },
}));

export default useChatStore;
