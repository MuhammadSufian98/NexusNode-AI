import crypto from "crypto";
import mongoose from "mongoose";
import { getUserQuotaStatus } from "../config/planLimits.js";

const userSchema = new mongoose.Schema(
  {
    full_name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
      match: /^[a-z0-9_]+$/,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    pwd_hash: {
      type: String,
      required: true,
      select: false,
      alias: "password",
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    avatar: {
      type: String,
      default: "",
    },
    avatarUrl: {
      type: String,
      default: "",
    },
    clearance: {
      type: String,
      default: "Lvl 4",
      trim: true,
    },
    nodesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    roleTitle: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "",
    },
    organization: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    personalization: {
      role: { type: String, default: "", trim: true, maxlength: 80 },
      customRole: { type: String, default: "", trim: true, maxlength: 80 },
      field: { type: String, default: "", trim: true, maxlength: 80 },
      customField: { type: String, default: "", trim: true, maxlength: 80 },
      qualification: { type: String, default: "", trim: true, maxlength: 80 },
      isComplete: { type: Boolean, default: false },
    },
    showTutorial: {
      type: Boolean,
      default: true,
    },
    ragPreferences: {
      domainRole: {
        type: String,
        enum: [
          "student",
          "teacher",
          "researcher",
          "student_researcher",
          "software_engineer",
          "legal_compliance",
          "financial_analyst",
          "general",
        ],
        default: "student",
      },
      responseStyle: {
        type: String,
        enum: [
          "concise_bullets",
          "detailed_academic",
          "executive_summary",
          "step_by_step",
        ],
        default: "detailed_academic",
      },
      citationStrictness: {
        type: String,
        enum: ["strict", "analytical"],
        default: "strict",
      },
      customInstructions: {
        type: String,
        trim: true,
        maxlength: 400,
        default: "",
      },
      piiRedactionEnabled: {
        type: Boolean,
        default: true,
      },
    },
    customLlmConfig: {
      preferredProvider: {
        type: String,
        enum: ["openai", "gemini"],
        default: "openai",
      },
      openaiKey: {
        type: String,
        default: null,
      },
      geminiKey: {
        type: String,
        default: null,
      },
      useCustomKeys: {
        type: Boolean,
        default: false,
      },
    },
    byok: {
      enabled: { type: Boolean, default: false },
      provider: {
        type: String,
        enum: ["groq", "openai", "gemini", "claude", null],
        default: null,
      },
      model: { type: String, default: null },
      keyHint: { type: String, default: null },
      encryptedKey: { type: String, select: false, default: null },
      iv: { type: String, select: false, default: null },
      authTag: { type: String, select: false, default: null },
      stats: {
        requests: { type: Number, default: 0 },
        promptTokens: { type: Number, default: 0 },
        completionTokens: { type: Number, default: 0 },
        totalTokens: { type: Number, default: 0 },
        lastUsedAt: { type: Date, default: null },
      },
      usageEvents: {
        type: [
          {
            _id: false,
            at: { type: Date, required: true },
            tokens: { type: Number, default: 0 },
            promptTokens: { type: Number, default: 0 },
            completionTokens: { type: Number, default: 0 },
          },
        ],
        default: [],
      },
      rateLimitSnapshot: {
        remainingTokens: { type: Number, default: null },
        limitTokens: { type: Number, default: null },
        resetTokens: { type: String, default: null },
        updatedAt: { type: Date, default: null },
      },
    },
    generalPreferences: {
      theme: {
        type: String,
        enum: ["light", "dark"],
        default: "light",
      },
      language: {
        type: String,
        default: "en",
      },
    },
    plan: {
      type: String,
      enum: ["free", "pro", "enterprise"],
      default: "free",
    },
    planTier: {
      type: String,
      enum: ["standard", "pro", "unlimited"],
      required: true,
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
    tokensUsedToday: {
      type: Number,
      default: 0,
    },
    webSearchesUsedToday: {
      type: Number,
      default: 0,
    },
    dailyUsageDate: {
      type: String,
      default: "",
    },
    usage: {
      tokensUsedThisMonth: {
        type: Number,
        default: 0,
      },
      billingCycleStart: {
        type: Date,
        default: Date.now,
      },
    },
  },
  { timestamps: true },
);

userSchema.methods.getQuotaStatus = function () {
  return getUserQuotaStatus(this);
};

userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.pwd_hash;
    delete ret.__v;
    if (ret.customLlmConfig && typeof ret.customLlmConfig === "object") {
      delete ret.customLlmConfig.openaiKey;
      delete ret.customLlmConfig.geminiKey;
    }
    if (ret.byok && typeof ret.byok === "object") {
      delete ret.byok.encryptedKey;
      delete ret.byok.iv;
      delete ret.byok.authTag;
    }
    return ret;
  },
});

userSchema.set("toObject", {
  transform: (_doc, ret) => {
    delete ret.pwd_hash;
    delete ret.__v;
    if (ret.byok && typeof ret.byok === "object") {
      delete ret.byok.encryptedKey;
      delete ret.byok.iv;
      delete ret.byok.authTag;
    }
    return ret;
  },
});

const User = mongoose.model("User", userSchema);

/**
 * Startup migration helper: ensures any legacy User records missing a `username`
 * receive a unique, valid username derived from their email prefix + 4-digit suffix.
 */
export async function migrateLegacyUsernames() {
  const legacyUsers = await User.find({
    $or: [
      { username: { $exists: false } },
      { username: null },
      { username: "" },
    ],
  })
    .select("_id email")
    .lean();

  if (!legacyUsers.length) return 0;

  let migrated = 0;
  for (const legacyUser of legacyUsers) {
    const emailPrefix = String(legacyUser.email || "user")
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 19) || "user";

    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix = String(crypto.randomInt(1000, 10000));
      const candidate = `${emailPrefix}${suffix}`.slice(0, 24);
      const exists = await User.exists({ username: candidate });
      if (!exists) {
        await User.updateOne(
          { _id: legacyUser._id },
          { $set: { username: candidate } },
        );
        migrated++;
        break;
      }
    }
  }
  return migrated;
}

export { getUserQuotaStatus };
export default User;
