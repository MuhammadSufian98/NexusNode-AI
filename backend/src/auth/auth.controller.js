import crypto from "crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
// Legacy SMTP (Nodemailer) commented out — Brevo HTTPS API replaced SMTP for Render Free.
// import nodemailer from "nodemailer";

import User, { getUserQuotaStatus } from "./auth.model.js";
import SystemConfig from "../models/SystemConfig.js";
import TempCode from "./tempCode.model.js";
import { logger } from "../utils/logger.js";
import {
  sanitizeUserForClient,
  findForbiddenAccountField,
  formatByokSummary,
} from "../utils/sanitizeUser.js";

const SIX_DIGIT_CODE_MIN = 100000;
const SIX_DIGIT_CODE_MAX = 999999;
const OTP_TTL_MS = 5 * 60 * 1000;
const RESET_OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const APP_ENV = (process.env.APP_ENV || "development").toLowerCase();
const IS_PRODUCTION = APP_ENV === "production";
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
const RESERVED_USERNAMES = new Set([
  "admin",
  "root",
  "system",
  "support",
  "nexusnode",
  "api",
  "dashboard",
]);

// Legacy SMTP transporter commented out — Brevo HTTPS API replaced SMTP for Render Free.
// const mailTransporter = nodemailer.createTransport({
//   host: "smtp.gmail.com",
//   port: 587,
//   secure: false,
//   connectionTimeout: 10000,
//   greetingTimeout: 10000,
//   auth: {
//     user: process.env.GMAIL_USER,
//     pass: process.env.GMAIL_PASS,
//   },
// });

const signToken = (user) =>
  jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      username: user.username,
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" },
  );

const normalizeEmail = (value = "") =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const normalizeUsername = (value = "") =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const sanitizePersonalizationField = (value = "") =>
  typeof value === "string" ? value.trim().slice(0, 80) : "";

const buildPersonalizationPayload = (raw = {}) => {
  if (!raw || typeof raw !== "object") {
    return {
      role: "",
      customRole: "",
      field: "",
      customField: "",
      qualification: "",
      isComplete: false,
    };
  }
  const role = sanitizePersonalizationField(raw.role);
  const customRole = sanitizePersonalizationField(raw.customRole);
  const field = sanitizePersonalizationField(raw.field);
  const customField = sanitizePersonalizationField(raw.customField);
  const qualification = sanitizePersonalizationField(raw.qualification);
  const isComplete = Boolean((role || customRole) && qualification);
  return { role, customRole, field, customField, qualification, isComplete };
};

const isEmailLike = (value = "") =>
  typeof value === "string" && value.length <= 254 && /^\S+@\S+\.\S+$/.test(value);

const maskEmail = (email = "") => {
  const [localPart, domain = ""] = email.split("@");
  if (!localPart || !domain) return "unknown";
  const visible = localPart.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(localPart.length - 2, 1))}@${domain}`;
};

const publicUser = (user) => {
  const sanitized = sanitizeUserForClient(user);
  const p = sanitized.personalization || {};
  return {
    id: String(sanitized._id),
    email: sanitized.email,
    username: sanitized.username || "",
    full_name: sanitized.full_name,
    name: sanitized.full_name,
    isVerified: Boolean(sanitized.isVerified),
    avatar: sanitized.avatar || "",
    avatarUrl: sanitized.avatarUrl || "",
    clearance: sanitized.clearance || "Lvl 4",
    nodesCount: Number(sanitized.nodesCount || 0),
    showTutorial: sanitized.showTutorial === true,
    personalization: {
      role: p.role || "",
      customRole: p.customRole || "",
      field: p.field || "",
      customField: p.customField || "",
      qualification: p.qualification || "",
      isComplete: Boolean(p.isComplete),
    },
    byok: formatByokSummary(sanitized.byok),
  };
};

const sendVerificationCode = async (
  email,
  contextLabel = "VERIFY_EMAIL",
  purpose = "signup",
  ttlMs = OTP_TTL_MS,
) => {
  const otpCode = String(crypto.randomInt(SIX_DIGIT_CODE_MIN, SIX_DIGIT_CODE_MAX + 1));

  const expiresAt = new Date(Date.now() + ttlMs);
  const ttlMinutes = Math.max(1, Math.round(ttlMs / 60000));

  logger.info("auth_otp_requested", {
    context: contextLabel,
    purpose,
    provider: "brevo",
    email: maskEmail(email),
    collection: TempCode.collection.name,
  });

  await TempCode.findOneAndUpdate(
    { email, purpose },
    { email, purpose, code: otpCode, attempts: 0, verified: false, expiresAt },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
    },
  );

  const subject = "🔐 Secure Access: Your Neural Verification Code";
  const text = `Your NexusNode AI verification code is ${otpCode}. It expires in ${ttlMinutes} minute${ttlMinutes === 1 ? "" : "s"}.`;
  const html = `
          <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; padding: 40px 20px; color: #1e293b;">
            <div style="max-width: 500px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);">
              
              <div style="background: linear-gradient(135deg, #e11d48 0%, #f97316 100%); padding: 30px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 900; letter-spacing: -1px;">NexusNode<span style="opacity: 0.8;">AI</span></h1>
              </div>

              <div style="padding: 40px; text-align: center;">
                <div style="background-color: #fff1f2; color: #e11d48; display: inline-block; padding: 8px 16px; border-radius: 99px; font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 20px;">
                  Security Protocol Active
                </div>
                
                <h2 style="margin: 0 0 10px 0; font-size: 20px; color: #0f172a;">Verify Your Identity</h2>
                <p style="color: #64748b; font-size: 14px; margin-bottom: 30px; line-height: 1.5;">
                  An operator has requested access to the NexusNode network. Use the neural code below to authorize this session.
                </p>

                <div style="background-color: #f1f5f9; border: 1px dashed #cbd5e1; border-radius: 16px; padding: 20px; margin-bottom: 30px;">
                  <span style="font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #0f172a;">
                    ${otpCode}
                  </span>
                </div>

                <p style="color: #94a3b8; font-size: 11px; margin-bottom: 0;">
                  This code will expire in <strong style="color: #e11d48;">${ttlMinutes} minute${ttlMinutes === 1 ? "" : "s"}</strong>. <br>
                  If you did not request this, please ignore this email.
                </p>
              </div>

              <div style="background-color: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #f1f5f9;">
                <p style="color: #cbd5e1; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin: 0;">
                  Shielding Your Neural Data &copy; 2026 NexusNode AI
                </p>
              </div>
            </div>
          </div>
        `;

  // Legacy SMTP (Nodemailer) delivery commented out — Brevo HTTPS API replaced SMTP for Render Free.
  // logger.info("auth_smtp_handshake_start", {
  //   context: contextLabel,
  //   email: maskEmail(email),
  // });
  //
  // try {
  //   await mailTransporter.sendMail({
  //     from: `"NexusNode AI" <${process.env.GMAIL_USER}>`,
  //     to: email,
  //     subject,
  //     text,
  //     html,
  //   });
  //   logger.info("auth_smtp_handshake_success", {
  //     context: contextLabel,
  //     email: maskEmail(email),
  //   });
  // } catch (error) {
  //   logger.error("auth_smtp_handshake_failed", {
  //     context: contextLabel,
  //     email: maskEmail(email),
  //     error: error.message,
  //   });
  //   throw error;
  // }

  const brevoApiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.GMAIL_USER?.trim();

  if (!brevoApiKey) {
    logger.error("auth_brevo_handshake_failed", {
      context: contextLabel,
      email: maskEmail(email),
      error: "BREVO_API_KEY is not configured",
    });
    const deliveryError = new Error("Email delivery failed");
    deliveryError.statusCode = 503;
    deliveryError.code = "EMAIL_DELIVERY_FAILED";
    throw deliveryError;
  }

  if (!senderEmail) {
    logger.error("auth_brevo_handshake_failed", {
      context: contextLabel,
      email: maskEmail(email),
      error: "GMAIL_USER sender email is not configured",
    });
    const deliveryError = new Error("Email delivery failed");
    deliveryError.statusCode = 503;
    deliveryError.code = "EMAIL_DELIVERY_FAILED";
    throw deliveryError;
  }

  logger.info("auth_brevo_handshake_start", {
    context: contextLabel,
    email: maskEmail(email),
  });

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoApiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: "NexusNode AI", email: senderEmail },
        to: [{ email }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "");
      throw new Error(`Brevo API error (${response.status}): ${errorBody.slice(0, 300)}`);
    }

    logger.info("auth_brevo_handshake_success", {
      context: contextLabel,
      email: maskEmail(email),
    });
  } catch (error) {
    logger.error("auth_brevo_handshake_failed", {
      context: contextLabel,
      email: maskEmail(email),
      error: error.message,
    });
    const deliveryError = new Error("Email delivery failed");
    deliveryError.statusCode = 503;
    deliveryError.code = "EMAIL_DELIVERY_FAILED";
    throw deliveryError;
  }
};

export const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers?.authorization;
    let token = null;

    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    }

    if (!token) {
      logger.warn("auth_missing_token", {
        requestId: req.id,
        path: req.originalUrl,
      });
      return res.status(401).json({ message: "Unauthorized" });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
    const user = await User.findById(payload.sub).select(
      "_id email username full_name ragPreferences",
    );

    if (!user) {
      logger.warn("auth_user_not_found", {
        requestId: req.id,
        userId: String(payload?.sub || ""),
        path: req.originalUrl,
      });
      return res.status(401).json({ message: "Unauthorized" });
    }

    req.user = user;
    return next();
  } catch (error) {
    logger.warn("auth_token_invalid", {
      requestId: req.id,
      path: req.originalUrl,
      error: error?.message || "Invalid token",
    });
    return res.status(401).json({ message: "Unauthorized" });
  }
};

export const checkUsername = async (req, res) => {
  try {
    const username = normalizeUsername(req.query?.username);

    if (!USERNAME_REGEX.test(username)) {
      return res.status(200).json({
        available: false,
        message:
          "Username must be 3-24 characters using lowercase letters, numbers, or underscores.",
      });
    }

    if (RESERVED_USERNAMES.has(username)) {
      return res.status(200).json({
        available: false,
        message: "This username is reserved.",
      });
    }

    const existing = await User.findOne({ username }).select("_id").lean();
    if (existing) {
      return res.status(200).json({
        available: false,
        message: "Username is already taken.",
      });
    }

    return res.status(200).json({
      available: true,
      message: "Username is available.",
    });
  } catch (error) {
    logger.error("auth_check_username_failed", { error: error.message });
    return res.status(500).json({
      available: false,
      message: "Failed to check username availability.",
    });
  }
};

export const verifyEmail = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);

    if (!email || !isEmailLike(email)) {
      return res.status(400).json({ message: "Valid email is required" });
    }

    await sendVerificationCode(email, "VERIFY_EMAIL");

    return res.status(200).json({
      message: "Verification code sent to email",
      expires_in_seconds: 300,
    });
  } catch (error) {
    if (error?.code === "EMAIL_DELIVERY_FAILED" || error?.statusCode === 503) {
      return res.status(503).json({
        code: "EMAIL_DELIVERY_FAILED",
        message: "Failed to send verification code. Please try again shortly.",
      });
    }
    return res
      .status(500)
      .json({ message: "Failed to send verification code" });
  }
};

export const verifySignupOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const code =
      typeof req.body?.code === "string" || typeof req.body?.code === "number"
        ? String(req.body.code).trim()
        : "";

    if (!email || !isEmailLike(email) || !code) {
      return res.status(400).json({
        success: false,
        message: "Valid email and verification code are required.",
      });
    }

    const record = await TempCode.findOne({
      email,
      purpose: { $in: ["signup", null] },
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      return res.status(400).json({
        success: false,
        message: "Verification code expired. Please request a new code.",
      });
    }

    if ((record.attempts || 0) >= MAX_OTP_ATTEMPTS) {
      await TempCode.deleteOne({ _id: record._id });
      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Please request a new code.",
      });
    }

    if (record.code !== code) {
      record.attempts = (record.attempts || 0) + 1;
      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        await TempCode.deleteOne({ _id: record._id });
        return res.status(429).json({
          success: false,
          message: "Too many incorrect attempts. Please request a new code.",
        });
      }
      await record.save();
      return res.status(400).json({
        success: false,
        message: "Invalid verification code. Please check and try again.",
      });
    }

    record.verified = true;
    await record.save();

    return res.status(200).json({
      success: true,
      message: "Email verified successfully.",
    });
  } catch (error) {
    logger.error("auth_verify_signup_otp_failed", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Failed to verify signup code.",
    });
  }
};

export const register = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const username = normalizeUsername(req.body?.username);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const rawName = req.body?.full_name ?? req.body?.name;
    const full_name = typeof rawName === "string" ? rawName.trim() : "";
    const code = typeof req.body?.code === "string" || typeof req.body?.code === "number"
      ? String(req.body.code).trim()
      : "";

    if (!email || !isEmailLike(email) || !username || !password || !full_name || !code) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    if (!USERNAME_REGEX.test(username) || RESERVED_USERNAMES.has(username)) {
      return res.status(400).json({
        message:
          "Username must be 3-24 lowercase alphanumeric/underscore characters and not reserved.",
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res
        .status(400)
        .json({ message: "Password must be between 8 and 128 characters" });
    }

    const [existingEmail, existingUsername] = await Promise.all([
      User.findOne({ email }).select("_id").lean(),
      User.findOne({ username }).select("_id").lean(),
    ]);

    if (existingEmail) {
      logger.warn("auth_register_duplicate_email", {
        email: maskEmail(email),
        collection: User.collection.name,
      });
      return res.status(409).json({ message: "Email already registered" });
    }

    if (existingUsername) {
      logger.warn("auth_register_duplicate_username", {
        username,
        collection: User.collection.name,
      });
      return res.status(409).json({ message: "Username already taken" });
    }

    const otpRecord = await TempCode.findOne({
      email,
      purpose: { $in: ["signup", null] },
      expiresAt: { $gt: new Date() },
    });

    if (!otpRecord) {
      logger.warn("auth_register_invalid_otp", {
        email: maskEmail(email),
        collection: TempCode.collection.name,
      });
      return res.status(400).json({ message: "Invalid or expired OTP code" });
    }

    if ((otpRecord.attempts || 0) >= MAX_OTP_ATTEMPTS) {
      await TempCode.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({
        message: "Too many failed attempts. Please request a new verification code.",
      });
    }

    if (otpRecord.code !== code) {
      otpRecord.attempts = (otpRecord.attempts || 0) + 1;
      if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
        await TempCode.deleteOne({ _id: otpRecord._id });
        return res.status(429).json({
          message: "Too many failed attempts. Please request a new verification code.",
        });
      }
      await otpRecord.save();
      logger.warn("auth_register_invalid_otp", {
        email: maskEmail(email),
        collection: TempCode.collection.name,
      });
      return res.status(400).json({ message: "Invalid or expired OTP code" });
    }

    const sysConfig = await SystemConfig.findOne({
      configKey: "default_user_limits",
    }).lean();
    if (!sysConfig) {
      return res.status(503).json({
        success: false,
        message: "System configuration is not initialized. Please try again later.",
      });
    }

    const pwd_hash = await bcrypt.hash(password, 12);
    const personalization = buildPersonalizationPayload(req.body?.personalization);

    const user = await User.create({
      email,
      username,
      full_name,
      pwd_hash,
      isVerified: true,
      showTutorial: true,
      personalization,
      planTier: sysConfig.planTier,
      limits: { ...sysConfig.limits },
      features: { ...sysConfig.features },
      tokensUsedToday: 0,
      webSearchesUsedToday: 0,
      dailyUsageDate: new Date().toISOString().slice(0, 10),
    });

    logger.info("auth_register_success", {
      userId: String(user._id),
      email: maskEmail(email),
      username,
      collection: User.collection.name,
    });

    await TempCode.deleteOne({ _id: otpRecord._id });
    logger.info("auth_register_otp_consumed", {
      email: maskEmail(email),
      collection: TempCode.collection.name,
    });

    const token = signToken(user);
    res.cookie("token", token, {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: IS_PRODUCTION ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(201).json({
      message: "Registration successful",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    logger.error("auth_register_failed", { error: error.message });
    return res.status(500).json({ message: "Registration failed" });
  }
};

export const login = async (req, res) => {
  try {
    const rawIdentifier = req.body?.identifier ?? req.body?.email ?? "";
    const identifier = typeof rawIdentifier === "string" ? rawIdentifier.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!identifier || !password || password.length > 128) {
      return res
        .status(400)
        .json({ message: "Username or email and password are required" });
    }

    const query = identifier.includes("@")
      ? { email: identifier }
      : { username: identifier };

    const user = await User.findOne(query).select(
      "_id email username full_name pwd_hash isVerified avatar avatarUrl clearance nodesCount personalization",
    );
    if (!user) {
      logger.warn("auth_login_user_not_found", {
        identifierType: identifier.includes("@") ? "email" : "username",
        collection: User.collection.name,
      });
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const passwordOk = await bcrypt.compare(password, user.pwd_hash);
    if (!passwordOk) {
      logger.warn("auth_login_invalid_password", { email: maskEmail(user.email) });
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = signToken(user);

    res.cookie("token", token, {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: IS_PRODUCTION ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    logger.info("auth_login_success", {
      userId: String(user._id),
      email: maskEmail(user.email),
      cookie: "token",
    });

    return res.status(200).json({
      message: "Login successful",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    logger.error("auth_login_failed", { error: error.message });
    return res.status(500).json({ message: "Login failed" });
  }
};

export const logout = async (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: IS_PRODUCTION ? "none" : "lax",
  });
  logger.info("auth_logout_success", { cookie: "token" });
  return res.status(200).json({ message: "Logout successful" });
};

export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const quota = await getUserQuotaStatus(user);
    const quotaResetAt = quota?.tokens?.resetsAt
      ? new Date(quota.tokens.resetsAt).toISOString()
      : null;

    return res.status(200).json({
      user: {
        ...publicUser(user),
        quotaResetAt,
      },
      quotaResetAt,
    });
  } catch (error) {
    logger.error("auth_get_me_failed", { error: error.message });
    return res.status(500).json({ message: "Failed to load user profile" });
  }
};

export const updateTutorialFlag = async (req, res) => {
  try {
    const forbiddenField = findForbiddenAccountField(req);
    if (forbiddenField) {
      return res.status(403).json({
        message: `Modification of protected field '${forbiddenField}' is forbidden.`,
      });
    }

    const nextValue = Boolean(req.body?.showTutorial);
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { showTutorial: nextValue } },
      { new: true },
    ).lean();

    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({
      showTutorial: updatedUser.showTutorial === true,
      user: publicUser(updatedUser),
    });
  } catch (error) {
    logger.error("auth_tutorial_update_failed", { error: error.message });
    return res.status(500).json({ message: "Failed to update tutorial preference" });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email || !isEmailLike(email)) {
      return res.status(400).json({
        success: false,
        message: "Valid email is required.",
      });
    }

    const user = await User.findOne({ email }).select("_id email").lean();
    if (user) {
      try {
        await sendVerificationCode(
          email,
          "PASSWORD_RESET",
          "password_reset",
          RESET_OTP_TTL_MS,
        );
      } catch (mailErr) {
        logger.error("auth_forgot_password_mail_failed", {
          email: maskEmail(email),
          error: mailErr.message,
        });
      }
    }

    return res.status(200).json({
      success: true,
      message:
        "If an account exists for this email, a verification code has been sent.",
    });
  } catch (error) {
    logger.error("auth_forgot_password_failed", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Failed to process password reset request.",
    });
  }
};

export const verifyResetOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const code =
      typeof req.body?.code === "string" || typeof req.body?.code === "number"
        ? String(req.body.code).trim()
        : "";

    if (!email || !isEmailLike(email) || !code) {
      return res.status(400).json({
        success: false,
        message: "Valid email and verification code are required.",
      });
    }

    const otpRecord = await TempCode.findOne({
      email,
      purpose: "password_reset",
      expiresAt: { $gt: new Date() },
    });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired verification code.",
      });
    }

    if ((otpRecord.attempts || 0) >= MAX_OTP_ATTEMPTS) {
      await TempCode.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({
        success: false,
        message: "Too many failed attempts. Please request a new verification code.",
      });
    }

    if (otpRecord.code !== code) {
      otpRecord.attempts = (otpRecord.attempts || 0) + 1;
      if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
        await TempCode.deleteOne({ _id: otpRecord._id });
        return res.status(429).json({
          success: false,
          message: "Too many failed attempts. Please request a new verification code.",
        });
      }
      await otpRecord.save();
      return res.status(400).json({
        success: false,
        message: "Invalid verification code.",
      });
    }

    const resetToken = jwt.sign(
      { email, purpose: "password_reset" },
      process.env.JWT_SECRET,
      { expiresIn: "10m" },
    );

    return res.status(200).json({
      success: true,
      resetToken,
    });
  } catch (error) {
    logger.error("auth_verify_reset_otp_failed", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Failed to verify reset code.",
    });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const resetToken = typeof req.body?.resetToken === "string" ? req.body.resetToken.trim() : "";
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

    if (!resetToken || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "resetToken and newPassword are required.",
      });
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must be between 8 and 128 characters.",
      });
    }

    let payload;
    try {
      payload = jwt.verify(resetToken, process.env.JWT_SECRET, {
        algorithms: ["HS256"],
      });
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired reset token.",
      });
    }

    if (payload?.purpose !== "password_reset" || !payload?.email) {
      return res.status(401).json({
        success: false,
        message: "Invalid reset token.",
      });
    }

    const pwd_hash = await bcrypt.hash(newPassword, 12);
    const updatedUser = await User.findOneAndUpdate(
      { email: payload.email },
      { $set: { pwd_hash } },
      { new: true },
    ).select("_id");

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "Account not found.",
      });
    }

    await TempCode.deleteMany({
      email: payload.email,
      purpose: "password_reset",
    });

    return res.status(200).json({
      success: true,
      message: "Password reset successful.",
    });
  } catch (error) {
    logger.error("auth_reset_password_failed", { error: error.message });
    return res.status(500).json({
      success: false,
      message: "Failed to reset password.",
    });
  }
};
