import mongoose from "mongoose";

const systemConfigSchema = new mongoose.Schema(
  {
    configKey: {
      type: String,
      required: true,
      unique: true,
      default: "default_user_limits",
    },
    planTier: {
      type: String,
      enum: ["standard", "pro", "unlimited"],
      default: "standard",
    },
    limits: {
      dailyTokenLimit: { type: Number, required: true },
      maxDocuments: { type: Number, required: true },
      maxDocumentSizeMb: { type: Number, required: true },
      maxDocumentGroups: { type: Number, required: true },
      maxDailyWebSearches: { type: Number, required: true },
      maxMessagesPerConversation: { type: Number, required: true },
    },
    features: {
      allowWebFallback: { type: Boolean, required: true },
      allowMultiPdfGroups: { type: Boolean, required: true },
      allowExport: { type: Boolean, required: true },
    },
  },
  { timestamps: true },
);

const SystemConfig =
  mongoose.models.SystemConfig ||
  mongoose.model("SystemConfig", systemConfigSchema);

export default SystemConfig;
