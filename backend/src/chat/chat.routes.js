import express from "express";
import { requireAuth } from "../auth/auth.controller.js";
import {
  handleChatMessage,
  handleChatStream,
  createConversation,
  getUserConversations,
  getConversationMessages,
  deleteConversation,
  editChatMessage,
} from "./chat.controller.js";

const router = express.Router();

// 1. Streaming Chat Dispatch (Server-Sent Events)
router.post("/stream", requireAuth, handleChatStream);

// 2. Unary Chat Message Dispatch (REST Endpoints)
router.post("/message", requireAuth, handleChatMessage);
router.post("/messages", requireAuth, handleChatMessage);

// 3. Conversation Management (Canonical REST)
router.post("/conversations", requireAuth, createConversation);
router.get("/conversations", requireAuth, getUserConversations);
router.get(
  "/conversations/:conversationId/messages",
  requireAuth,
  getConversationMessages,
);
router.delete("/conversations/:id", requireAuth, deleteConversation);

// 4. Edit Message
router.put("/message/:id", requireAuth, editChatMessage);
router.put("/messages/:id", requireAuth, editChatMessage);

export default router;
