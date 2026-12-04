"use client";

import { create } from "zustand";
import { toast } from "react-hot-toast";
import { chatApi } from "@/services/chatApi";
import { useDocumentStore } from "./useDocumentStore";
import { useAuth } from "./authStore";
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

/**
 * Domain store for Chat, Conversations, and Neural Citations
 */
export const useChatStore = create((set, get) => ({
  messages: [],
  conversationsList: [],
  conversations: [], // Alias for conversationsList
  activeConversationId: null,
  conversationId: null, // Alias for activeConversationId
  pendingPrompt: null,
  isProcessing: false,
  isStreaming: false,
  streamingMessageId: null,
  abortController: null,

  // Direct Setters
  setMessages: (messages) => set({ messages }),
  setIsProcessing: (isProcessing) => set({ isProcessing }),
  setIsStreaming: (isStreaming) => set({ isStreaming }),
  setStreamingMessageId: (streamingMessageId) => set({ streamingMessageId }),
  setActiveConversationId: (id) =>
    set({ activeConversationId: id, conversationId: id }),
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
      const updated = state.conversationsList.map((c) =>
        c._id === conversationId || c.id === conversationId
          ? { ...c, title: trimmed }
          : c
      );
      return {
        conversationsList: updated,
        conversations: updated,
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
  sendMessage: async (text, documentId = null) => {
    if (!text || !text.trim()) return;

    const docStore = useDocumentStore.getState();
    const selectedIds = Array.isArray(docStore.selectedDocumentIds)
      ? docStore.selectedDocumentIds.filter(Boolean)
      : [];
    const targetDocId =
      documentId ||
      docStore.selectedDocument?.id ||
      docStore.selectedDocument?._id ||
      selectedIds[0];

    if (!targetDocId) {
      toast.error("Please select a document first.");
      return;
    }

    const activeGroupId = docStore.activeGroupId || null;
    const effectiveDocIds =
      selectedIds.length > 0 ? selectedIds : [String(targetDocId)];

    let currentConvId = get().activeConversationId || get().conversationId;

    if (!currentConvId) {
      const newSession = await get().createChatSession(targetDocId);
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

      await chatApi.streamChatMessage({
        message: text,
        conversationId: currentConvId,
        documentId: targetDocId,
        documentIds: effectiveDocIds,
        groupId: activeGroupId,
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
          if (donePayload?.title || donePayload?.conversationTitle) {
            receivedServerTitle = true;
            get().renameConversationLocal(
              currentConvId,
              donePayload.title || donePayload.conversationTitle
            );
          }
          set((state) => ({
            isStreaming: false,
            streamingMessageId: null,
            messages: state.messages.map((msg) =>
              msg.id === assistantMsgId
                ? {
                    ...msg,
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
          if (metaPayload?.title || metaPayload?.conversationTitle) {
            receivedServerTitle = true;
            get().renameConversationLocal(
              currentConvId,
              metaPayload.title || metaPayload.conversationTitle
            );
          }
        },
      });

      set((state) => {
        const currentConv = state.conversationsList.find(
          (c) => c._id === currentConvId || c.id === currentConvId
        );
        const shouldAutoRename =
          !receivedServerTitle &&
          currentConv &&
          isDefaultConversationTitle(currentConv.title);
        const fallbackTitle = shouldAutoRename
          ? summarizePromptTitle(text)
          : currentConv?.title;

        const updatedConversations = state.conversationsList.map((c) =>
          c._id === currentConvId || c.id === currentConvId
            ? {
                ...c,
                ...(fallbackTitle ? { title: fallbackTitle } : {}),
                lastMessage: text.slice(0, 50),
                updatedAt: new Date().toISOString(),
              }
            : c
        );

        return {
          messages: state.messages.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content: accumulatedContent || msg.content || "Insight retrieved.",
                  citations: accumulatedCitations.length > 0 ? accumulatedCitations : msg.citations,
                  isStreaming: false,
                  status: msg.content || accumulatedContent ? (msg.status === "done" ? "done" : "typing") : "done",
                }
              : msg
          ),
          conversationsList: updatedConversations,
          conversations: updatedConversations,
          isStreaming: false,
          streamingMessageId: null,
        };
      });
    } catch (error) {
      if (error.name === "CanceledError" || error.name === "AbortError") {
        set((state) => ({
          messages: state.messages.filter((m) => m.id !== assistantMsgId),
          isStreaming: false,
          streamingMessageId: null,
        }));
      } else {
        set((state) => ({
          messages: state.messages.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content: `Error: ${error.userFriendlyMessage || error.message || "Request failed"}`,
                  isStreaming: false,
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
          return {
            conversationsList: updated,
            conversations: updated,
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
