import {
  getRequest,
  postRequest,
  putRequest,
  deleteRequest,
  handleUnauthorizedSession,
} from "@/lib/httpClient";
import API_BASE_URL from "@/lib/apiBaseUrl";

/**
 * Stream a chat prompt using Fetch ReadableStream (SSE reader)
 * @param {object} params
 * @param {string} params.message - Prompt text
 * @param {string} [params.conversationId] - Active conversation ID
 * @param {string} [params.documentId] - Active document ID
 * @param {string} [params.workspaceId] - Workspace identifier
 * @param {AbortSignal} [params.signal] - Abort controller signal
 * @param {function} [params.onMeta] - Callback for metadata event: (meta)
 * @param {function} [params.onCitations] - Callback for candidate citations: (citations)
 * @param {function} [params.onToken] - Callback for each streaming token: (token, fullText)
 * @param {function} [params.onCitationsVerified] - Callback for verified citations: (citations, assistantMessageId)
 * @param {function} [params.onDone] - Callback when generation completes
 * @param {function} [params.onError] - Error callback
 * @param {function} [params.onCitation] - Backward-compatible alias for onCitations
 * @param {function} [params.onComplete] - Backward-compatible alias for onDone: (fullText, metadata)
 * @returns {Promise<string>} Accumulated response text
 */
export async function streamChatMessage({
  message,
  conversationId,
  documentId,
  documentIds,
  groupId,
  workspaceId,
  searchMode = "pdf",
  conversationType,
  originMessageId,
  onMeta,
  onCitations,
  onToken,
  onCitationsVerified,
  onTitleUpdated,
  onDone,
  onError,
  signal,
  onCitation,
  onComplete,
}) {
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("token") ||
        localStorage.getItem("jwt") ||
        localStorage.getItem("authToken")
      : null;

  const baseUrl = (API_BASE_URL || "http://localhost:5000").replace(/\/$/, "");
  const normalizedDocIds = Array.isArray(documentIds) && documentIds.length > 0
    ? documentIds.filter(Boolean).map(String)
    : undefined;
  const targetDocId = documentId || normalizedDocIds?.[0] || workspaceId;
  const payload = {
    message,
    prompt: message,
    conversationId,
    sessionId: conversationId,
    ...(targetDocId
      ? {
          documentId: targetDocId,
          workspace_id: targetDocId,
          workspaceId: targetDocId,
        }
      : {}),
    ...(normalizedDocIds ? { documentIds: normalizedDocIds } : {}),
    ...(groupId ? { groupId } : {}),
    searchMode,
    ...(conversationType ? { conversationType } : {}),
    ...(originMessageId ? { originMessageId } : {}),
  };

  try {
    // Attempt real-time SSE stream endpoint first
    let response;
    try {
      response = await fetch(`${baseUrl}/api/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        signal,
        body: JSON.stringify(payload),
      });
    } catch (fetchErr) {
      if (fetchErr.name === "AbortError") throw fetchErr;
      // If /api/chat/stream fails to connect, fallback to /api/chat/message
      response = null;
    }

    // Fallback to standard endpoint if streaming endpoint is unavailable (e.g. 404)
    if (!response || (!response.ok && response.status === 404)) {
      const fallbackData = await postRequest("/api/chat/message", payload, { signal });
      const answer =
        fallbackData.assistantMessage?.content ||
        fallbackData.answer ||
        fallbackData.content ||
        "";
      const citations =
        fallbackData.assistantMessage?.citations ||
        fallbackData.citations ||
        [];

      if (citations.length > 0) {
        onCitations?.(citations);
        onCitation?.(citations);
        onCitationsVerified?.(citations, fallbackData.assistantMessage?.id);
      }
      if (onToken) onToken(answer, answer);
      if (onDone) onDone(fallbackData);
      if (onComplete) onComplete(answer, fallbackData);
      return answer;
    }

    if (!response.ok) {
      if (response.status === 401) {
        handleUnauthorizedSession();
      }
      const errorJson = await response.json().catch(() => ({}));
      const err = new Error(
        errorJson.message ||
        errorJson.error ||
        `Chat request failed with status ${response.status}`
      );
      throw err;
    }

    // If server returned plain JSON instead of event-stream
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await response.json();
      const answer = data.assistantMessage?.content || data.answer || data.content || "";
      const citations = data.assistantMessage?.citations || data.citations || [];
      if (citations.length > 0) {
        onCitations?.(citations);
        onCitation?.(citations);
        onCitationsVerified?.(citations, data.assistantMessage?.id);
      }
      if (onToken) onToken(answer, answer);
      if (onDone) onDone(data);
      if (onComplete) onComplete(answer, data);
      return answer;
    }

    // Process ReadableStream (SSE events) safely across chunk boundaries
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let accumulatedText = "";
    let buffer = "";

    const processSseChunk = (chunk) => {
      const lines = chunk.split("\n");
      let eventName = null;
      let dataPayload = "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (trimmed.startsWith("event:")) {
          eventName = trimmed.slice(6).trim();
        } else if (trimmed.startsWith("data:")) {
          const d = trimmed.slice(5).trim();
          dataPayload = dataPayload ? dataPayload + "\n" + d : d;
        }
      }

      if (!dataPayload) return false;

      if (dataPayload === "[DONE]") {
        onDone?.();
        onComplete?.(accumulatedText);
        return true;
      }

      let parsed = null;
      try {
        parsed = JSON.parse(dataPayload);
      } catch {
        // Raw text token chunk
        accumulatedText += dataPayload;
        onToken?.(dataPayload, accumulatedText);
        return false;
      }

      const eventType =
        eventName ||
        parsed.type ||
        (parsed.token !== undefined ? "token" : (parsed.citations ? "citations" : null));

      switch (eventType) {
        case "meta":
          onMeta?.(parsed);
          if (parsed.title || parsed.conversationTitle) {
            onTitleUpdated?.(parsed.title || parsed.conversationTitle, parsed);
          }
          break;
        case "title_updated":
          if (parsed.title || parsed.conversationTitle) {
            onTitleUpdated?.(parsed.title || parsed.conversationTitle, parsed);
          }
          break;
        case "citations":
        case "citation": {
          const rawCits = parsed.citations || (Array.isArray(parsed) ? parsed : [parsed]);
          onCitations?.(rawCits);
          onCitation?.(rawCits);
          break;
        }
        case "token": {
          const tokenChunk = parsed.token ?? parsed.content ?? parsed.text ?? "";
          accumulatedText += tokenChunk;
          onToken?.(tokenChunk, accumulatedText);
          break;
        }
        case "citations_verified": {
          const verified = parsed.citations || [];
          onCitationsVerified?.(verified, parsed.assistantMessageId);
          onCitations?.(verified);
          onCitation?.(verified);
          break;
        }
        case "done":
          if (parsed.title || parsed.conversationTitle) {
            onTitleUpdated?.(parsed.title || parsed.conversationTitle, parsed);
          }
          onDone?.(parsed);
          onComplete?.(accumulatedText, parsed);
          return true;
        case "error": {
          const streamErr = new Error(parsed.message || parsed.error || "Stream encountered an error");
          throw streamErr;
        }
        default:
          if (parsed.token !== undefined || parsed.content !== undefined || parsed.text !== undefined) {
            const textPiece = parsed.token ?? parsed.content ?? parsed.text ?? "";
            accumulatedText += textPiece;
            onToken?.(textPiece, accumulatedText);
          } else if (parsed.citations) {
            onCitations?.(parsed.citations);
            onCitation?.(parsed.citations);
          }
          break;
      }
      return false;
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");
      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() || "";

      for (const chunk of chunks) {
        if (processSseChunk(chunk)) {
          return accumulatedText;
        }
      }
    }

    if (buffer.trim()) {
      buffer = buffer.replace(/\r\n/g, "\n");
      for (const chunk of buffer.split("\n\n")) {
        if (chunk.trim() && processSseChunk(chunk)) {
          return accumulatedText;
        }
      }
    }

    onDone?.();
    if (onComplete) onComplete(accumulatedText);
    return accumulatedText;
  } catch (error) {
    if (error.name === "AbortError") {
      onDone?.();
      return accumulatedText;
    }
    if (onError) onError(error);
    throw error;
  }
}

/**
 * Send a chat message or prompt to RAG endpoint (backward-compatible wrapper)
 */
export async function sendMessage(
  { message, conversationId, documentId, searchMode = "pdf", signal },
  config = {}
) {
  const payload = {
    message,
    prompt: message,
    conversationId,
    sessionId: conversationId,
    documentId,
    searchMode,
    workspace_id: documentId,
  };

  return postRequest("/api/chat/message", payload, {
    signal,
    ...config,
  });
}

/**
 * Create a new conversation thread
 */
export async function createConversation(
  documentId,
  title = "New Conversation",
  config = {},
  extra = {}
) {
  const payload = {
    ...(documentId ? { documentId, workspace_id: documentId } : {}),
    title,
    ...(extra?.conversationType
      ? { conversationType: extra.conversationType, type: extra.conversationType }
      : {}),
    ...(extra?.originConversationId ? { originConversationId: extra.originConversationId } : {}),
    ...(extra?.originDocumentId ? { originDocumentId: extra.originDocumentId } : {}),
    ...(extra?.originDocumentName ? { originDocumentName: extra.originDocumentName } : {}),
    ...(extra?.originConversationTitle ? { originConversationTitle: extra.originConversationTitle } : {}),
    ...(extra?.originMessageId ? { originMessageId: extra.originMessageId } : {}),
    ...(Array.isArray(extra?.documentIds) && extra.documentIds.length > 0
      ? { documentIds: extra.documentIds }
      : {}),
    ...(extra?.groupId ? { groupId: extra.groupId } : {}),
  };

  return postRequest("/api/chat/conversations", payload, config);
}

/**
 * Fetch all conversations, optionally filtered by documentId or type
 */
export async function getConversations(documentId, config = {}, extra = {}) {
  const params = {
    ...(documentId ? { documentId } : {}),
    ...(extra?.type ? { type: extra.type } : {}),
  };
  return getRequest("/api/chat/conversations", params, config);
}

/**
 * Fetch all messages for a specific conversation
 */
export async function getMessages(conversationId, config = {}) {
  return getRequest(
    `/api/chat/conversations/${conversationId}/messages`,
    {},
    config
  );
}

/**
 * Delete a conversation thread by ID
 */
export async function deleteConversation(conversationId, config = {}) {
  return deleteRequest(`/api/chat/conversations/${conversationId}`, config);
}

/**
 * Edit a specific message's prompt/content
 */
export async function editMessage(id, content, config = {}) {
  return putRequest(`/api/chat/message/${id}`, { content }, config);
}

export const chatApi = {
  streamChatMessage,
  sendMessage,
  createConversation,
  getConversations,
  getMessages,
  deleteConversation,
  editMessage,
};

export default chatApi;
