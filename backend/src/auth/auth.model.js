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
    ragPreferences: {
      domainRole: {
        type: String,
        enum: [
          "student_researcher",
          "software_engineer",
          "legal_compliance",
          "financial_analyst",
          "general",
        ],
        default: "student_researcher",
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

const User = mongoose.model("User", userSchema);

export { getUserQuotaStatus };
export default User;
