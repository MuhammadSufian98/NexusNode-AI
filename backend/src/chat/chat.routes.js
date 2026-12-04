import express from "express";
import { requireAuth } from "../auth/auth.controller.js";
import { createRateLimiter } from "../middleware/rateLimit.middleware.js";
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

const chatLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: "Too many chat requests. Please wait a moment before sending more messages.",
});

// 1. Streaming Chat Dispatch (Server-Sent Events)
router.post("/stream", requireAuth, chatLimiter, handleChatStream);

// 2. Unary Chat Message Dispatch (REST Endpoints)
router.post("/message", requireAuth, chatLimiter, handleChatMessage);
router.post("/messages", requireAuth, chatLimiter, handleChatMessage);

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
router.put("/message/:id", requireAuth, chatLimiter, editChatMessage);
router.put("/messages/:id", requireAuth, chatLimiter, editChatMessage);

export default router;
