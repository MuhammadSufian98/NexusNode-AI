import express from "express";
import {
  checkUsername,
  forgotPassword,
  getMe,
  login,
  logout,
  register,
  requireAuth,
  resetPassword,
  updateTutorialFlag,
  verifyEmail,
  verifySignupOtp,
  verifyResetOtp,
} from "./auth.controller.js";
import { createRateLimiter } from "../middleware/rateLimit.middleware.js";

const router = express.Router();

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many authentication attempts. Please try again later.",
});

const usernameCheckLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: "Too many username checks. Please slow down.",
});

const passwordResetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many password reset requests. Please try again later.",
});

router.get("/check-username", usernameCheckLimiter, checkUsername);
router.post("/verify-email", authLimiter, verifyEmail);
router.post("/verify-signup-otp", authLimiter, verifySignupOtp);
router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/logout", logout);
router.get("/me", requireAuth, getMe);
router.patch("/tutorial", requireAuth, updateTutorialFlag);
router.post("/forgot-password", passwordResetLimiter, forgotPassword);
router.post("/verify-reset-otp", passwordResetLimiter, verifyResetOtp);
router.post("/reset-password", passwordResetLimiter, resetPassword);

export default router;
