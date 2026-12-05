import crypto from "crypto";
import bcrypt from "bcrypt";
import User, { getUserQuotaStatus } from "../auth/auth.model.js";
import Document from "../rag/documents.model.js";
import DocumentChunk from "../rag/documentChunks.model.js";
import Conversation from "../models/conversation.model.js";
import nodemailer from "nodemailer";
import TempCode from "../auth/tempCode.model.js";
import { logger } from "../utils/logger.js";
import cloudinary from "../utils/cloudinary.js";

const SIX_DIGIT_CODE_MIN = 100000;
const SIX_DIGIT_CODE_MAX = 999999;
const OTP_TTL_MS = 5 * 60 * 1000;

const mailTransporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASS,
  },
});

const normalizeEmail = (value = "") => value.trim().toLowerCase();

const isEmailLike = (value = "") => /^\S+@\S+\.\S+$/.test(value);

const maskEmail = (email = "") => {
  const [localPart, domain = ""] = email.split("@");
  if (!localPart || !domain) return "unknown";
  const visible = localPart.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(localPart.length - 2, 1))}@${domain}`;
};

const publicUser = (user, stats = {}) => {
  const ragPrefs = user.ragPreferences || {};
  const p = user.personalization || {};
  return {
    id: String(user._id),
    _id: String(user._id),
    email: user.email,
    username: user.username || "",
    full_name: user.full_name,
    name: user.full_name,
    isVerified: Boolean(user.isVerified),
    avatar: user.avatar || "",
    avatarUrl: user.avatarUrl || "",
    clearance: user.clearance || "Lvl 4",
    nodesCount: Number(user.nodesCount || 0),
    bio: user.bio || "",
    roleTitle: user.roleTitle || "",
    organization: user.organization || "",
    plan: user.planTier || user.plan || "standard",
    planTier: user.planTier || "standard",
    limits: user.limits || {},
    features: user.features || {},
    tokensUsedToday: Number(user.tokensUsedToday || 0),
    webSearchesUsedToday: Number(user.webSearchesUsedToday || 0),
    personalization: {
      role: p.role || "",
      customRole: p.customRole || "",
      field: p.field || "",
      customField: p.customField || "",
      qualification: p.qualification || "",
      isComplete: Boolean(p.isComplete),
    },
    ragPreferences: {
      domainRole: ragPrefs.domainRole || "student_researcher",
      responseStyle: ragPrefs.responseStyle || "detailed_academic",
      citationStrictness: ragPrefs.citationStrictness || "strict",
      customInstructions: ragPrefs.customInstructions || "",
      piiRedactionEnabled: ragPrefs.piiRedactionEnabled ?? true,
    },
    stats: {
      documentCount: Number(stats.documentCount ?? stats.indexedPdfs ?? 0),
      chunkCount: Number(stats.chunkCount ?? stats.vectorChunks ?? 0),
      conversationCount: Number(stats.conversationCount ?? stats.conversations ?? 0),
    },
    metrics: {
      indexedPdfs: Number(stats.documentCount ?? stats.indexedPdfs ?? 0),
      vectorChunks: Number(stats.chunkCount ?? stats.vectorChunks ?? 0),
      conversations: Number(stats.conversationCount ?? stats.conversations ?? 0),
    },
  };
};

const sendVerificationCode = async (email, contextLabel = "PROFILE_EMAIL_CHANGE") => {
  const otpCode = String(crypto.randomInt(SIX_DIGIT_CODE_MIN, SIX_DIGIT_CODE_MAX + 1));

  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await TempCode.findOneAndUpdate(
    { email },
    { email, code: otpCode, expiresAt },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
    },
  );

  await mailTransporter.sendMail({
    from: `"NexusNode AI" <${process.env.GMAIL_USER}>`,
    to: email,
    subject: "Verify your new NexusNode AI email",
    text: `Your NexusNode AI verification code is ${otpCode}. It expires in 5 minutes.`,
  });

  logger.info("profile_verification_code_generated", {
    context: contextLabel,
    email: maskEmail(email),
  });
};

export const getProfile = async (req, res) => {
  try {
    const startedAt = Date.now();
    const [user, documentCount, chunkCount, conversationCount] = await Promise.all([
      User.findById(req.user._id).select(
        "_id email username full_name isVerified avatar avatarUrl clearance nodesCount bio roleTitle organization personalization ragPreferences plan planTier limits features tokensUsedToday webSearchesUsedToday dailyUsageDate usage",
      ),
      Document.countDocuments({ userId: req.user._id }).catch(() => 0),
      DocumentChunk.countDocuments({ userId: req.user._id }).catch(() => 0),
      Conversation.countDocuments({ userId: req.user._id }).catch(() => 0),
    ]);

    if (!user) {
      logger.warn("profile_get_unauthorized", {
        requestId: req.id,
        userId: String(req.user?._id || ""),
      });
      return res.status(401).json({ message: "Unauthorized" });
    }

    const quota = await getUserQuotaStatus(user);
    const stats = { documentCount, chunkCount, conversationCount };
    const userPayload = publicUser(user, stats);
    const responsePayload = {
      ...userPayload,
      user: userPayload,
      stats,
      quota,
      planTier: user.planTier || "standard",
      limits: user.limits || {},
      features: user.features || {},
      tokensUsedToday: quota.tokensUsedToday,
      webSearchesUsedToday: quota.webSearchesUsedToday,
    };
    const responseBytes = Buffer.byteLength(JSON.stringify(responsePayload), "utf8");

    logger.info("profile_get_success", {
      requestId: req.id,
      userId: String(user._id),
      responseBytes,
      durationMs: Date.now() - startedAt,
    });

    return res.status(200).json(responsePayload);
  } catch (error) {
    logger.error("profile_get_failed", {
      requestId: req.id,
      userId: String(req.user?._id || ""),
      error: error.message,
    });
    return res.status(500).json({ message: "Failed to fetch profile" });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const rawName = req.body?.name !== undefined ? req.body.name : req.body?.full_name;
    const hasNameUpdate = rawName !== undefined;
    const nextEmailRaw = req.body?.email;
    const hasEmailUpdate = typeof nextEmailRaw === "string" && nextEmailRaw.trim().length > 0;
    const hasBioUpdate = req.body?.bio !== undefined;
    const hasRoleTitleUpdate = req.body?.roleTitle !== undefined;
    const hasOrgUpdate = req.body?.organization !== undefined;
    const hasRagPrefsUpdate = req.body?.ragPreferences !== undefined;

    if (
      !hasNameUpdate &&
      !hasEmailUpdate &&
      !hasBioUpdate &&
      !hasRoleTitleUpdate &&
      !hasOrgUpdate &&
      !hasRagPrefsUpdate
    ) {
      return res
        .status(400)
        .json({ message: "At least one valid profile field is required for update" });
    }

    const updateDoc = {};
    let emailChanged = false;

    if (hasNameUpdate) {
      const full_name = String(rawName).trim();
      if (!full_name || full_name.length < 2 || full_name.length > 120) {
        return res.status(400).json({
          message: "name must be between 2 and 120 characters",
        });
      }
      updateDoc.full_name = full_name;
    }

    if (hasEmailUpdate) {
      const nextEmail = normalizeEmail(nextEmailRaw);
      if (!nextEmail || !isEmailLike(nextEmail)) {
        return res.status(400).json({ message: "Valid email is required" });
      }

      if (nextEmail !== req.user.email) {
        const duplicate = await User.findOne({
          email: nextEmail,
          _id: { $ne: req.user._id },
        }).select("_id");

        if (duplicate) {
          return res.status(409).json({ message: "Email already in use" });
        }

        updateDoc.email = nextEmail;
        updateDoc.isVerified = false;
        emailChanged = true;
      }
    }

    if (hasBioUpdate) {
      if (typeof req.body.bio !== "string") {
        return res.status(400).json({ message: "bio must be a string" });
      }
      if (req.body.bio.length > 500) {
        return res.status(400).json({ message: "bio must not exceed 500 characters" });
      }
      updateDoc.bio = req.body.bio.trim();
    }

    if (hasRoleTitleUpdate) {
      if (typeof req.body.roleTitle !== "string") {
        return res.status(400).json({ message: "roleTitle must be a string" });
      }
      if (req.body.roleTitle.length > 80) {
        return res.status(400).json({ message: "roleTitle must not exceed 80 characters" });
      }
      updateDoc.roleTitle = req.body.roleTitle.trim();
    }

    if (hasOrgUpdate) {
      if (typeof req.body.organization !== "string") {
        return res.status(400).json({ message: "organization must be a string" });
      }
      if (req.body.organization.length > 100) {
        return res.status(400).json({ message: "organization must not exceed 100 characters" });
      }
      updateDoc.organization = req.body.organization.trim();
    }

    if (hasRagPrefsUpdate) {
      if (typeof req.body.ragPreferences !== "object" || req.body.ragPreferences === null) {
        return res.status(400).json({ message: "ragPreferences must be an object" });
      }

      const allowedDomainRoles = new Set([
        "student_researcher",
        "software_engineer",
        "legal_compliance",
        "financial_analyst",
        "general",
      ]);
      const allowedResponseStyles = new Set([
        "concise_bullets",
        "detailed_academic",
        "executive_summary",
        "step_by_step",
      ]);
      const allowedCitationStrictness = new Set(["strict", "analytical"]);

      const {
        domainRole,
        responseStyle,
        citationStrictness,
        customInstructions,
        piiRedactionEnabled,
      } = req.body.ragPreferences;

      if (domainRole !== undefined) {
        if (!allowedDomainRoles.has(domainRole)) {
          return res.status(400).json({
            message: `Invalid domainRole. Allowed: ${Array.from(allowedDomainRoles).join(", ")}`,
          });
        }
        updateDoc["ragPreferences.domainRole"] = domainRole;
      }

      if (responseStyle !== undefined) {
        if (!allowedResponseStyles.has(responseStyle)) {
          return res.status(400).json({
            message: `Invalid responseStyle. Allowed: ${Array.from(allowedResponseStyles).join(", ")}`,
          });
        }
        updateDoc["ragPreferences.responseStyle"] = responseStyle;
      }

      if (citationStrictness !== undefined) {
        if (!allowedCitationStrictness.has(citationStrictness)) {
          return res.status(400).json({
            message: `Invalid citationStrictness. Allowed: ${Array.from(allowedCitationStrictness).join(", ")}`,
          });
        }
        updateDoc["ragPreferences.citationStrictness"] = citationStrictness;
      }

      if (customInstructions !== undefined) {
        if (typeof customInstructions !== "string") {
          return res.status(400).json({ message: "customInstructions must be a string" });
        }
        if (customInstructions.length > 400) {
          return res.status(400).json({ message: "customInstructions must not exceed 400 characters" });
        }
        updateDoc["ragPreferences.customInstructions"] = customInstructions.trim();
      }

      if (piiRedactionEnabled !== undefined) {
        if (typeof piiRedactionEnabled !== "boolean") {
          return res.status(400).json({ message: "piiRedactionEnabled must be a boolean" });
        }
        updateDoc["ragPreferences.piiRedactionEnabled"] = piiRedactionEnabled;
      }
    }

    if (!Object.keys(updateDoc).length) {
      const current = await User.findById(req.user._id).select(
        "_id email full_name isVerified avatar avatarUrl clearance nodesCount bio roleTitle organization ragPreferences plan usage",
      );
      const userPayload = publicUser(current);
      return res.status(200).json({
        message: "Profile unchanged",
        user: userPayload,
        ...userPayload,
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updateDoc },
      {
        runValidators: true,
        returnDocument: "after",
      },
    ).select(
      "_id email full_name isVerified avatar avatarUrl clearance nodesCount bio roleTitle organization ragPreferences plan usage",
    );

    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    if (emailChanged) {
      await sendVerificationCode(updatedUser.email);
      logger.info("profile_email_changed", {
        requestId: req.id,
        userId: String(updatedUser._id),
        nextEmail: maskEmail(updatedUser.email),
      });
    } else {
      logger.info("profile_updated", {
        requestId: req.id,
        userId: String(updatedUser._id),
      });
    }

    const userPayload = publicUser(updatedUser);
    return res.status(200).json({
      message: emailChanged
        ? "Profile updated. Verification code sent to new email"
        : "Profile updated",
      emailVerificationRequired: emailChanged,
      user: userPayload,
      ...userPayload,
    });
  } catch (error) {
    logger.error("profile_update_failed", {
      requestId: req.id,
      userId: String(req.user?._id || ""),
      error: error.message,
    });
    return res.status(500).json({ message: "Failed to update profile" });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      !newPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Both currentPassword and newPassword are required.",
      });
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        success: false,
        message: "New password must be between 8 and 128 characters long.",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must differ from current password.",
      });
    }

    const user = await User.findById(req.user._id).select("+password +pwd_hash");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const currentHash = user.password || user.pwd_hash;
    if (!currentHash) {
      return res.status(500).json({ success: false, message: "User password hash not found." });
    }

    const isMatch = await bcrypt.compare(currentPassword, currentHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    user.pwd_hash = newHash;
    if (user.password !== undefined) {
      user.password = newHash;
    }
    await user.save();

    logger.info("profile_password_changed", {
      userId: String(user._id),
      requestId: req.id,
    });

    return res.status(200).json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (error) {
    logger.error("profile_change_password_failed", {
      userId: String(req.user?._id || ""),
      error: error.message,
    });
    return res.status(500).json({
      success: false,
      message: "Failed to update password.",
    });
  }
};

const hasValidImageMagicBytes = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  const isPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp =
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP";
  return isPng || isJpeg || isWebp;
};

export const uploadAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Avatar file is required" });
    }

    const contentType = req.file.mimetype || "image/png";
    const allowedContentTypes = new Set([
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/webp",
    ]);

    if (!allowedContentTypes.has(contentType) || !hasValidImageMagicBytes(req.file.buffer)) {
      return res.status(400).json({
        message: "Unsupported or invalid avatar image. Use PNG, JPG, JPEG, or WEBP",
      });
    }

    const user = await User.findById(req.user._id).select("avatar");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const uploadToCloudinary = () => {
      return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          { folder: "nexusnode_avatars" },
          (error, result) => {
            if (error) return reject(error);
            resolve(result);
          }
        );
        uploadStream.end(req.file.buffer);
      });
    };

    const cloudinaryResult = await uploadToCloudinary();
    const avatar = cloudinaryResult.public_id;
    const avatarUrl = cloudinaryResult.secure_url;

    if (user.avatar) {
      try {
        await cloudinary.uploader.destroy(user.avatar);
      } catch (destroyErr) {
        logger.error("profile_avatar_destroy_failed", {
          userId: String(user._id),
          error: destroyErr.message,
        });
      }
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { avatar, avatarUrl },
      {
        runValidators: true,
        returnDocument: "after",
      },
    ).select("_id email full_name isVerified avatar avatarUrl clearance nodesCount");

    logger.info("profile_avatar_updated", {
      requestId: req.id,
      userId: String(updatedUser._id),
      filename: avatar,
      avatarUrl,
    });

    return res.status(200).json({
      message: "Avatar uploaded successfully",
      user: publicUser(updatedUser),
    });
  } catch (error) {
    logger.error("profile_avatar_upload_failed", {
      requestId: req.id,
      userId: String(req.user?._id || ""),
      error: error.message,
    });
    return res.status(500).json({ message: "Failed to upload avatar" });
  }
};

export const deleteAvatar = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("avatar");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.avatar) {
      try {
        await cloudinary.uploader.destroy(user.avatar);
      } catch (destroyErr) {
        logger.error("profile_avatar_delete_failed", {
          userId: String(user._id),
          error: destroyErr.message,
        });
      }
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: "", avatarUrl: "" },
      {
        runValidators: true,
        returnDocument: "after",
      },
    ).select("_id email full_name isVerified avatar avatarUrl clearance nodesCount");

    logger.info("profile_avatar_deleted", {
      requestId: req.id,
      userId: String(updatedUser._id),
    });

    return res.status(200).json({
      message: "Avatar removed successfully",
      user: publicUser(updatedUser),
    });
  } catch (error) {
    logger.error("profile_avatar_delete_failed", {
      requestId: req.id,
      userId: String(req.user?._id || ""),
      error: error.message,
    });
    return res.status(500).json({ message: "Failed to delete avatar" });
  }
};

const sanitizePersonalizationStr = (val = "") =>
  typeof val === "string" ? val.trim().slice(0, 80) : "";

// PUT /api/profile/personalization
export const updatePersonalization = async (req, res) => {
  try {
    const role = sanitizePersonalizationStr(req.body?.role);
    const customRole = sanitizePersonalizationStr(req.body?.customRole);
    const field = sanitizePersonalizationStr(req.body?.field);
    const customField = sanitizePersonalizationStr(req.body?.customField);
    const qualification = sanitizePersonalizationStr(req.body?.qualification);

    const personalization = {
      role,
      customRole,
      field,
      customField,
      qualification,
      isComplete: true,
    };

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { personalization } },
      {
        runValidators: true,
        returnDocument: "after",
      },
    ).select(
      "_id email username full_name isVerified avatar avatarUrl clearance nodesCount bio roleTitle organization personalization ragPreferences plan usage",
    );

    if (!updatedUser) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const userPayload = publicUser(updatedUser);
    return res.status(200).json({
      success: true,
      user: userPayload,
      personalization: userPayload.personalization,
    });
  } catch (error) {
    logger.error("profile_personalization_update_failed", {
      requestId: req.id,
      userId: String(req.user?._id || ""),
      error: error.message,
    });
    return res.status(500).json({ message: "Failed to update personalization" });
  }
};
