import mongoose from "mongoose";

const citationSchema = new mongoose.Schema(
  {
    citationNumber: {
      type: Number,
    },
    chunkId: {
      type: String,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
    },
    fileName: {
      type: String,
    },
    documentName: {
      type: String,
    },
    documentTitle: {
      type: String,
    },
    pageNumber: {
      type: Number,
      default: 1,
    },
    text: {
      type: String,
    },
    textSnippet: {
      type: String,
    },
    snippet: {
      type: String,
    },
    textExcerpt: {
      type: String,
    },
    similarity: {
      type: Number,
      default: 0.85,
    },
    similarityScore: {
      type: Number,
      default: 0.85,
    },
    score: {
      type: Number,
      default: 0.85,
    },
  },
  { _id: false },
);

const webCitationSchema = new mongoose.Schema(
  {
    index: {
      type: Number,
      required: true,
    },
    title: {
      type: String,
    },
    url: {
      type: String,
      required: true,
    },
    snippet: {
      type: String,
    },
    score: {
      type: Number,
    },
    sourceType: {
      type: String,
      default: "web",
    },
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    citations: {
      type: [citationSchema],
      default: [],
    },
    sourceType: {
      type: String,
      enum: ["pdf", "pdf_empty", "web"],
      default: "pdf",
    },
    canWebFallback: {
      type: Boolean,
      default: false,
    },
    fallbackQuery: {
      type: String,
      default: "",
    },
    webCitations: {
      type: [webCitationSchema],
      default: [],
    },
    linkedWebConversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

const Message = mongoose.model("Message", messageSchema);
export default Message;
