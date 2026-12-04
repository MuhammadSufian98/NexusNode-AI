"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Eye,
  EyeOff,
  ArrowRight,
  Mail,
  Lock,
  Fingerprint,
  ChevronLeft,
  ShieldCheck,
  KeyRound,
  User,
} from "lucide-react";
import toast from "react-hot-toast";
import GlassButton from "@/components/Button";
import { useAuth } from "@/store/authStore";
import {
  forgotPassword,
  verifyResetOtp,
  resetPassword,
} from "@/services/authApi";

const LoginFormInput = ({
  icon,
  label,
  placeholder,
  type = "text",
  isPassword,
  showPass,
  onTogglePass,
  value,
  onChange,
  rightAction,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between px-0.5">
      <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
        {label}
      </label>
      {rightAction}
    </div>
    <div className="relative group">
      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-accent transition-colors z-10">
        {icon}
      </div>
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full bg-surface-elevated border border-border-subtle rounded-xl py-2.5 pl-10 pr-10 text-sm text-text-primary placeholder:text-text-muted outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft transition-all"
        required
      />
      {isPassword && (
        <button
          type="button"
          onClick={onTogglePass}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors z-10 cursor-pointer"
          aria-label={showPass ? "Hide password" : "Show password"}
        >
          {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      )}
    </div>
  </div>
);

const cardSlideVariants = {
  initial: { x: 18, opacity: 0 },
  animate: { x: 0, opacity: 1 },
  exit: { x: -18, opacity: 0 },
};

const LoginForm = () => {
  const router = useRouter();
  const {
    loginForm,
    loginShowPass,
    loading,
    error,
    setLoginField,
    toggleLoginPass,
    login,
    switchView,
    clearError,
  } = useAuth();

  // Forgot Password 3-step state: "login" | "forgot-request" | "forgot-verify" | "forgot-reset"
  const [flowStep, setFlowStep] = useState("login");
  const [resetEmail, setResetEmail] = useState("");
  const [resetOtp, setResetOtp] = useState(["", "", "", "", "", ""]);
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState("");
  const otpRefs = useRef([]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleOpenForgot = () => {
    clearError();
    setResetError("");
    const currentId = String(loginForm.identifier || loginForm.email || "").trim();
    setResetEmail(currentId.includes("@") ? currentId : "");
    setResetOtp(["", "", "", "", "", ""]);
    setResetToken("");
    setNewPassword("");
    setConfirmPassword("");
    setFlowStep("forgot-request");
  };

  const handleBackToSignIn = () => {
    setResetError("");
    clearError();
    setFlowStep("login");
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const ok = await login();
    if (ok) {
      router.push("/dashboard");
    }
  };

  const handleRequestResetOtp = async (e) => {
    e?.preventDefault();
    if (!resetEmail.trim()) return;
    setResetLoading(true);
    setResetError("");
    try {
      await forgotPassword(resetEmail.trim());
      setResendCooldown(60);
      setFlowStep("forgot-verify");
      toast.success("Verification code sent to your email.");
    } catch (err) {
      setResetError(err?.userFriendlyMessage || err?.message || "Failed to send reset code.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    const next = [...resetOtp];
    next[index] = value.slice(-1);
    setResetOtp(next);
    if (value && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !resetOtp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyResetOtp = async (e) => {
    e.preventDefault();
    const code = resetOtp.join("");
    if (code.length < 6) {
      setResetError("Please enter the 6-digit verification code.");
      return;
    }
    setResetLoading(true);
    setResetError("");
    try {
      const res = await verifyResetOtp({ email: resetEmail.trim(), code });
      const token = res?.resetToken || res?.token || res?.data?.resetToken || code;
      setResetToken(token);
      setFlowStep("forgot-reset");
    } catch (err) {
      setResetError(err?.userFriendlyMessage || err?.message || "Invalid or expired code.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setResetError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("Passwords do not match.");
      return;
    }
    setResetLoading(true);
    setResetError("");
    try {
      await resetPassword({
        resetToken,
        newPassword,
        email: resetEmail.trim(),
      });
      toast.success("Password updated. You can now sign in.");
      setLoginField("identifier", resetEmail.trim());
      setLoginField("password", "");
      setFlowStep("login");
    } catch (err) {
      setResetError(err?.userFriendlyMessage || err?.message || "Failed to reset password.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ x: "-100%" }}
      animate={{ x: 0 }}
      exit={{ x: "-100%" }}
      transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
      className="w-full lg:w-1/2 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-88 p-6 lg:p-8 bg-surface/85 backdrop-blur-xl border border-border-subtle shadow-2xl rounded-[2.5rem] overflow-hidden">
        <AnimatePresence mode="wait">
          {flowStep === "login" && (
            <motion.div
              key="login-step"
              variants={cardSlideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="mb-6">
                <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center mb-3 shadow-md shadow-accent/20">
                  <Fingerprint size={22} />
                </div>
                <h1 className="text-2xl font-black text-text-primary tracking-tight">
                  Welcome back
                </h1>
                <p className="text-text-muted text-[13px] font-medium leading-tight mt-1">
                  Sign in to your NexusNode knowledge vault.
                </p>
              </header>

              <form className="space-y-3.5" onSubmit={handleLoginSubmit}>
                <LoginFormInput
                  icon={<User size={15} />}
                  label="Email or Username"
                  placeholder="name@domain.com or @username"
                  value={loginForm.identifier || loginForm.email || ""}
                  onChange={(e) => setLoginField("identifier", e.target.value)}
                />
                <LoginFormInput
                  icon={<Lock size={15} />}
                  label="Password"
                  placeholder="••••••••"
                  type={loginShowPass ? "text" : "password"}
                  isPassword
                  showPass={loginShowPass}
                  onTogglePass={toggleLoginPass}
                  value={loginForm.password}
                  onChange={(e) => setLoginField("password", e.target.value)}
                  rightAction={
                    <button
                      type="button"
                      onClick={handleOpenForgot}
                      className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  }
                />
                {error ? (
                  <p className="text-xs text-rose-500 font-semibold">{error}</p>
                ) : null}
                <GlassButton
                  type="submit"
                  className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 mt-4 group cursor-pointer"
                >
                  {loading ? "Signing in..." : "Sign in"}
                  <ArrowRight
                    size={16}
                    className="group-hover:translate-x-1 transition-transform"
                  />
                </GlassButton>
              </form>

              <div className="mt-6 pt-5 border-t border-border-subtle flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => switchView("signup")}
                  className="group text-text-muted font-bold text-[10px] uppercase tracking-widest cursor-pointer"
                >
                  New Operator?
                  <span className="text-accent group-hover:underline ml-1">
                    Create account
                  </span>
                </button>
              </div>
            </motion.div>
          )}

          {flowStep === "forgot-request" && (
            <motion.div
              key="forgot-request-step"
              variants={cardSlideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="mb-6">
                <button
                  type="button"
                  onClick={handleBackToSignIn}
                  className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase hover:text-accent mb-2.5 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={12} /> Back to sign in
                </button>
                <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center mb-3 shadow-md shadow-accent/20">
                  <Mail size={20} />
                </div>
                <h1 className="text-xl font-black text-text-primary tracking-tight">
                  Reset Password
                </h1>
                <p className="text-text-muted text-[13px] font-medium leading-tight mt-1">
                  Enter your account email to receive a 6-digit recovery code.
                </p>
              </header>

              <form className="space-y-4" onSubmit={handleRequestResetOtp}>
                <LoginFormInput
                  icon={<Mail size={15} />}
                  label="Account Email"
                  type="email"
                  placeholder="you@domain.com"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                />
                {resetError ? (
                  <p className="text-xs text-rose-500 font-semibold">{resetError}</p>
                ) : null}
                <GlassButton
                  type="submit"
                  disabled={resetLoading}
                  className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 cursor-pointer disabled:opacity-60"
                >
                  {resetLoading ? "Sending code..." : "Send recovery code"}
                  <ArrowRight size={16} />
                </GlassButton>
              </form>
            </motion.div>
          )}

          {flowStep === "forgot-verify" && (
            <motion.div
              key="forgot-verify-step"
              variants={cardSlideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="mb-6">
                <button
                  type="button"
                  onClick={handleBackToSignIn}
                  className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase hover:text-accent mb-2.5 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={12} /> Back to sign in
                </button>
                <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center mb-3 shadow-md shadow-accent/20">
                  <ShieldCheck size={20} />
                </div>
                <h1 className="text-xl font-black text-text-primary tracking-tight">
                  Verify Code
                </h1>
                <p className="text-text-muted text-[13px] font-medium leading-tight mt-1">
                  Enter the 6-digit code sent to {resetEmail}.
                </p>
              </header>

              <form className="space-y-5" onSubmit={handleVerifyResetOtp}>
                <div className="flex justify-between gap-2">
                  {resetOtp.map((val, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        otpRefs.current[i] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={val}
                      onChange={(e) => handleOtpChange(i, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(i, e)}
                      className="w-full h-12 text-center text-lg font-bold bg-surface-elevated text-text-primary border border-border-subtle rounded-xl focus:border-accent focus:ring-2 focus:ring-accent-soft outline-none transition-all"
                    />
                  ))}
                </div>
                {resetError ? (
                  <p className="text-xs text-rose-500 font-semibold">{resetError}</p>
                ) : null}
                <GlassButton
                  type="submit"
                  disabled={resetLoading}
                  className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 cursor-pointer disabled:opacity-60"
                >
                  {resetLoading ? "Verifying..." : "Verify code"}
                  <ArrowRight size={16} />
                </GlassButton>
              </form>

              <div className="mt-5 pt-4 border-t border-border-subtle flex items-center justify-center">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || resetLoading}
                  onClick={() => handleRequestResetOtp()}
                  className="text-xs font-semibold text-accent hover:underline disabled:text-text-muted disabled:no-underline cursor-pointer disabled:cursor-default"
                >
                  {resendCooldown > 0
                    ? `Resend code in ${resendCooldown}s`
                    : "Resend code"}
                </button>
              </div>
            </motion.div>
          )}

          {flowStep === "forgot-reset" && (
            <motion.div
              key="forgot-reset-step"
              variants={cardSlideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="mb-6">
                <button
                  type="button"
                  onClick={handleBackToSignIn}
                  className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase hover:text-accent mb-2.5 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={12} /> Back to sign in
                </button>
                <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center mb-3 shadow-md shadow-accent/20">
                  <KeyRound size={20} />
                </div>
                <h1 className="text-xl font-black text-text-primary tracking-tight">
                  Set New Password
                </h1>
                <p className="text-text-muted text-[13px] font-medium leading-tight mt-1">
                  Choose a strong password (minimum 8 characters).
                </p>
              </header>

              <form className="space-y-3.5" onSubmit={handleResetPasswordSubmit}>
                <LoginFormInput
                  icon={<Lock size={15} />}
                  label="New Password"
                  placeholder="••••••••"
                  type={showNewPass ? "text" : "password"}
                  isPassword
                  showPass={showNewPass}
                  onTogglePass={() => setShowNewPass((p) => !p)}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <LoginFormInput
                  icon={<Lock size={15} />}
                  label="Confirm Password"
                  placeholder="••••••••"
                  type={showConfirmPass ? "text" : "password"}
                  isPassword
                  showPass={showConfirmPass}
                  onTogglePass={() => setShowConfirmPass((p) => !p)}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                {resetError ? (
                  <p className="text-xs text-rose-500 font-semibold">{resetError}</p>
                ) : null}
                <GlassButton
                  type="submit"
                  disabled={resetLoading}
                  className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 mt-2 cursor-pointer disabled:opacity-60"
                >
                  {resetLoading ? "Updating..." : "Update password"}
                  <ArrowRight size={16} />
                </GlassButton>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

export default LoginForm;
