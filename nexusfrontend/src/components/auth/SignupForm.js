"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  Zap,
  CheckCircle2,
  ShieldCheck,
  ChevronLeft,
  ArrowRight,
  AtSign,
  Loader2,
  GraduationCap,
  Briefcase,
  Check,
} from "lucide-react";
import GlassButton from "@/components/Button";
import { useAuth } from "@/store/authStore";
import {
  checkUsernameAvailability,
  verifySignupOtp,
} from "@/services/authApi";
import {
  PERSONALIZATION_ROLES,
  PERSONALIZATION_FIELDS,
  PERSONALIZATION_QUALIFICATIONS,
} from "@/lib/personalizationOptions";

const SignupFormInput = ({
  icon,
  label,
  placeholder,
  type = "text",
  isPassword,
  showPass,
  onTogglePass,
  value,
  onChange,
  rightBadge,
  required = true,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between px-0.5">
      <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
        {label}
      </label>
      {rightBadge}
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
        required={required}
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

const slideVariants = {
  initial: (dir) => ({ x: dir >= 0 ? 24 : -24, opacity: 0 }),
  animate: { x: 0, opacity: 1 },
  exit: (dir) => ({ x: dir >= 0 ? -24 : 24, opacity: 0 }),
};

const SignupForm = ({ onSwitchToLogin }) => {
  const router = useRouter();
  const inputRefs = useRef([]);
  const {
    signupStep,
    signupForm,
    personalizationForm,
    signupShowPass,
    verificationCode,
    loading,
    error,
    requestVerificationCode,
    verifyAndRegister,
    setSignupStep,
    setSignupField,
    setPersonalizationField,
    setVerificationDigit,
    toggleSignupPass,
    clearError,
  } = useAuth();

  const [stepDir, setStepDir] = useState(1);
  const [usernameStatus, setUsernameStatus] = useState("idle"); // idle | checking | available | taken
  const [resendCooldown, setResendCooldown] = useState(0);
  const [calibrationStage, setCalibrationStage] = useState(0);

  // Step 2 real OTP verification states
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [otpShakeKey, setOtpShakeKey] = useState(0);

  const cleanUsername = String(signupForm.username || "").trim().toLowerCase();
  const effectiveUsernameStatus =
    cleanUsername.length < 3 ? "idle" : usernameStatus;

  // Debounced 350ms username availability check
  useEffect(() => {
    if (cleanUsername.length < 3) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!cancelled) setUsernameStatus("checking");
      try {
        const res = await checkUsernameAvailability(cleanUsername);
        if (cancelled) return;
        const available =
          typeof res?.available === "boolean"
            ? res.available
            : !res?.taken && !res?.exists;
        setUsernameStatus(available ? "available" : "taken");
      } catch {
        if (!cancelled) setUsernameStatus("idle");
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleanUsername]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Step 5: ~2.4s animated Finalizing & Personalizing RAG sequence -> /dashboard?page=chat
  useEffect(() => {
    if (signupStep !== "calibrating") return;
    const t1 = setTimeout(() => setCalibrationStage(1), 550);
    const t2 = setTimeout(() => setCalibrationStage(2), 1150);
    const t3 = setTimeout(() => setCalibrationStage(3), 1750);
    const t4 = setTimeout(() => {
      router.push("/dashboard?page=chat");
    }, 2400);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [signupStep, router]);

  const goStep = useCallback(
    (nextStep, direction = 1) => {
      clearError();
      setStepDir(direction);
      setSignupStep(nextStep);
    },
    [clearError, setSignupStep]
  );

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (effectiveUsernameStatus === "taken") return;
    setOtpError("");
    setOtpVerified(false);
    const ok = await requestVerificationCode();
    if (ok) {
      setStepDir(1);
      setResendCooldown(60);
    }
  };

  const submitOtpVerification = useCallback(
    async (codeToVerify) => {
      if (otpVerifying || otpVerified || codeToVerify.length < 6) return;
      setOtpVerifying(true);
      setOtpError("");
      clearError();

      try {
        await verifySignupOtp({
          email: String(signupForm.email || "").trim(),
          code: codeToVerify,
        });
        setOtpVerified(true);
        setTimeout(() => {
          goStep("role-field", 1);
        }, 350);
      } catch (err) {
        const msg =
          err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.userFriendlyMessage ||
          err?.message ||
          "Invalid or expired verification code.";
        setOtpError(msg);
        setOtpShakeKey((prev) => prev + 1);
        for (let idx = 0; idx < 6; idx += 1) {
          setVerificationDigit(idx, "");
        }
        setTimeout(() => {
          inputRefs.current[0]?.focus();
        }, 40);
      } finally {
        setOtpVerifying(false);
      }
    },
    [
      otpVerifying,
      otpVerified,
      signupForm.email,
      clearError,
      goStep,
      setVerificationDigit,
    ]
  );

  const handleVerifySubmit = (e) => {
    e.preventDefault();
    submitOtpVerification(verificationCode.join(""));
  };

  const handleSkipPersonalization = async () => {
    const ok = await verifyAndRegister({
      role: "",
      field: "",
      qualification: "",
      isComplete: false,
    });
    if (ok) {
      setCalibrationStage(0);
      goStep("calibrating", 1);
    }
  };

  const handleFinishPersonalize = async (e) => {
    e.preventDefault();
    const ok = await verifyAndRegister({
      ...personalizationForm,
      isComplete: true,
    });
    if (ok) {
      setCalibrationStage(0);
      goStep("calibrating", 1);
    }
  };

  const onCodeChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    if (otpError) setOtpError("");

    const digit = value.slice(-1);
    setVerificationDigit(index, digit);

    if (digit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    if (digit && index === 5) {
      const nextCode = verificationCode
        .map((d, idx) => (idx === 5 ? digit : d))
        .join("");
      if (nextCode.length === 6) {
        submitOtpVerification(nextCode);
      }
    }
  };

  const onCodeKeyDown = (index, e) => {
    if (e.key === "Backspace" && !verificationCode[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const isAuthPhase = signupStep === "register" || signupStep === "verify";
  const isPersonalizationPhase =
    signupStep === "role-field" || signupStep === "qualification";

  const resolvedFieldDisplay =
    personalizationForm.field === "Other"
      ? personalizationForm.customField || "General Knowledge"
      : personalizationForm.field || "General Knowledge";
  const resolvedQualDisplay =
    personalizationForm.qualification || "Standard";

  return (
    <motion.div
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
      className="w-full lg:w-1/2 flex items-center justify-center p-4 overflow-hidden"
    >
      <div className="w-full max-w-[420px] p-6 lg:p-7 bg-surface/85 backdrop-blur-xl border border-border-subtle shadow-2xl rounded-[2.25rem] overflow-hidden">
        {/* Minimal Focused Step Indicator (never leaks future personalization steps during auth) */}
        {isAuthPhase && (
          <div className="mb-5 flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
              {signupStep === "register"
                ? "Step 1 of 2 • Account Details"
                : "Step 2 of 2 • Verify Email"}
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  signupStep === "register"
                    ? "w-5 bg-accent"
                    : "w-2 bg-accent/50"
                }`}
              />
              <span
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  signupStep === "verify"
                    ? "w-5 bg-accent"
                    : "w-2 bg-border-subtle"
                }`}
              />
            </div>
          </div>
        )}

        {isPersonalizationPhase && (
          <div className="mb-5 flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
              {signupStep === "role-field"
                ? "Personalize 1 of 2 • Role & Field"
                : "Personalize 2 of 2 • Qualification"}
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  signupStep === "role-field"
                    ? "w-5 bg-accent"
                    : "w-2 bg-accent/50"
                }`}
              />
              <span
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  signupStep === "qualification"
                    ? "w-5 bg-accent"
                    : "w-2 bg-border-subtle"
                }`}
              />
            </div>
          </div>
        )}

        <AnimatePresence mode="wait" custom={stepDir}>
          {signupStep === "register" && (
            <motion.div
              key="step-register"
              custom={stepDir}
              variants={slideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="mb-5 text-left">
                <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center mb-3 shadow-md shadow-accent/20">
                  <Zap size={20} />
                </div>
                <h1 className="text-xl font-black text-text-primary tracking-tight">
                  Create Account
                </h1>
                <p className="text-text-muted text-xs font-medium leading-tight mt-1">
                  Set up your private NexusNode research identity.
                </p>
              </header>

              <form className="space-y-3" onSubmit={handleRegisterSubmit}>
                <SignupFormInput
                  icon={<User size={15} />}
                  label="Full Name"
                  placeholder="Alex Mercer"
                  value={signupForm.alias}
                  onChange={(e) => setSignupField("alias", e.target.value)}
                />

                <SignupFormInput
                  icon={<AtSign size={15} />}
                  label="User ID (Username)"
                  placeholder="alex_mercer"
                  value={signupForm.username}
                  onChange={(e) =>
                    setSignupField(
                      "username",
                      e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, "")
                    )
                  }
                  rightBadge={
                    effectiveUsernameStatus === "checking" ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-text-muted">
                        <Loader2 size={10} className="animate-spin" /> Checking
                      </span>
                    ) : effectiveUsernameStatus === "available" ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-500">
                        <Check size={10} /> Available
                      </span>
                    ) : effectiveUsernameStatus === "taken" ? (
                      <span className="text-[10px] font-mono font-semibold text-accent">
                        Already taken
                      </span>
                    ) : null
                  }
                />

                <SignupFormInput
                  icon={<Mail size={15} />}
                  label="Email"
                  type="email"
                  placeholder="hello@nexus.ai"
                  value={signupForm.email}
                  onChange={(e) => setSignupField("email", e.target.value)}
                />

                <SignupFormInput
                  icon={<Lock size={15} />}
                  label="Password"
                  placeholder="••••••••"
                  type={signupShowPass ? "text" : "password"}
                  isPassword
                  showPass={signupShowPass}
                  onTogglePass={toggleSignupPass}
                  value={signupForm.password}
                  onChange={(e) => setSignupField("password", e.target.value)}
                />

                {error ? (
                  <p className="text-xs text-rose-500 font-semibold">{error}</p>
                ) : null}

                <GlassButton
                  type="submit"
                  disabled={loading || effectiveUsernameStatus === "taken"}
                  className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 mt-3 cursor-pointer disabled:opacity-50"
                >
                  {loading ? "Sending code..." : "Continue"}
                  <ArrowRight size={16} />
                </GlassButton>
              </form>

              <div className="mt-5 pt-4 border-t border-border-subtle flex flex-col items-center">
                <button
                  type="button"
                  onClick={onSwitchToLogin}
                  className="group text-text-muted font-bold text-[10px] uppercase tracking-widest cursor-pointer"
                >
                  Existing User?{" "}
                  <span className="text-accent group-hover:underline ml-1">
                    Sign in
                  </span>
                </button>
              </div>
            </motion.div>
          )}

          {signupStep === "verify" && (
            <motion.div
              key="step-verify"
              custom={stepDir}
              variants={slideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="mb-5 text-left">
                <button
                  type="button"
                  onClick={() => goStep("register", -1)}
                  className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase hover:text-accent mb-2.5 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={12} /> Back
                </button>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center shadow-md shadow-accent/20">
                    <ShieldCheck size={20} />
                  </div>
                  {otpVerified && (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 font-mono text-[11px] font-semibold"
                    >
                      <CheckCircle2 size={12} />
                      <span>Email verified</span>
                    </motion.span>
                  )}
                </div>
                <h1 className="text-xl font-black text-text-primary tracking-tight">
                  Verify Email
                </h1>
                <p className="text-text-muted text-xs font-medium leading-tight mt-1">
                  Enter the 6-digit code sent to {signupForm.email || "your email"}.
                </p>
              </header>

              <form className="space-y-5" onSubmit={handleVerifySubmit}>
                <motion.div
                  key={otpShakeKey}
                  animate={
                    otpShakeKey > 0
                      ? { x: [0, -8, 8, -6, 6, 0] }
                      : { x: 0 }
                  }
                  transition={{ duration: 0.35 }}
                  className="flex justify-between gap-2"
                >
                  {verificationCode.map((val, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        inputRefs.current[i] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={val}
                      disabled={otpVerifying || otpVerified}
                      onChange={(e) => onCodeChange(i, e.target.value)}
                      onKeyDown={(e) => onCodeKeyDown(i, e)}
                      className={`w-full h-12 text-center text-lg font-bold rounded-xl outline-none transition-all ${
                        otpError
                          ? "bg-rose-500/5 text-text-primary border border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                          : otpVerified
                          ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/40"
                          : "bg-surface-elevated text-text-primary border border-border-subtle focus:border-accent focus:ring-2 focus:ring-accent-soft"
                      }`}
                    />
                  ))}
                </motion.div>

                {otpError ? (
                  <p className="text-xs text-rose-500 font-semibold">{otpError}</p>
                ) : null}

                <GlassButton
                  type="submit"
                  disabled={
                    otpVerifying ||
                    otpVerified ||
                    verificationCode.join("").length < 6
                  }
                  className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 cursor-pointer disabled:opacity-50"
                >
                  {otpVerifying ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : otpVerified ? (
                    <>
                      <CheckCircle2 size={16} />
                      <span>Verified</span>
                    </>
                  ) : (
                    <>
                      <span>Verify Email</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </GlassButton>
              </form>

              <div className="mt-5 pt-4 border-t border-border-subtle flex items-center justify-center">
                <button
                  type="button"
                  disabled={loading || otpVerifying || resendCooldown > 0}
                  onClick={async () => {
                    setOtpError("");
                    const ok = await requestVerificationCode();
                    if (ok) setResendCooldown(60);
                  }}
                  className="text-xs font-semibold text-accent hover:underline disabled:text-text-muted disabled:no-underline cursor-pointer disabled:cursor-default"
                >
                  {resendCooldown > 0
                    ? `Resend code in ${resendCooldown}s`
                    : "Resend code"}
                </button>
              </div>
            </motion.div>
          )}

          {signupStep === "role-field" && (
            <motion.div
              key="step-role-field"
              custom={stepDir}
              variants={slideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="mb-4 text-left">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 bg-accent-soft border border-accent/25 text-accent rounded-xl flex items-center justify-center shrink-0">
                    <Briefcase size={18} />
                  </div>
                  <div>
                    <h1 className="text-lg font-black text-text-primary tracking-tight">
                      Role & Field of Focus
                    </h1>
                    <p className="text-text-muted text-[11px] font-medium">
                      Tailor RAG citations and tone to your workflow.
                    </p>
                  </div>
                </div>
              </header>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Your Role
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PERSONALIZATION_ROLES.map((role) => {
                      const active = personalizationForm.role === role;
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setPersonalizationField("role", role)}
                          className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? "bg-accent-soft border-accent text-accent"
                              : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary hover:border-text-muted/40"
                          } ${role === "Other" ? "col-span-2" : ""}`}
                        >
                          {role}
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence>
                    {personalizationForm.role === "Other" && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: "easeOut" }}
                        className="overflow-hidden pt-1"
                      >
                        <input
                          type="text"
                          value={personalizationForm.customRole}
                          onChange={(e) =>
                            setPersonalizationField("customRole", e.target.value)
                          }
                          placeholder="Enter your role..."
                          className="w-full bg-surface-elevated border border-border-subtle focus:border-accent rounded-xl px-3 py-2 text-xs text-text-primary placeholder:text-text-muted outline-none"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Domain / Field
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PERSONALIZATION_FIELDS.map((field) => {
                      const active = personalizationForm.field === field;
                      return (
                        <button
                          key={field}
                          type="button"
                          onClick={() => setPersonalizationField("field", field)}
                          className={`px-3 py-1.5 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                            active
                              ? "bg-accent text-accent-fg border-accent"
                              : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary"
                          }`}
                        >
                          {field}
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence>
                    {personalizationForm.field === "Other" && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: "easeOut" }}
                        className="overflow-hidden pt-1"
                      >
                        <input
                          type="text"
                          value={personalizationForm.customField}
                          onChange={(e) =>
                            setPersonalizationField("customField", e.target.value)
                          }
                          placeholder="Enter your field..."
                          className="w-full bg-surface-elevated border border-border-subtle focus:border-accent rounded-xl px-3 py-2 text-xs text-text-primary placeholder:text-text-muted outline-none"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {error ? (
                  <p className="text-xs text-rose-500 font-semibold">{error}</p>
                ) : null}

                <div className="pt-1 space-y-2">
                  <GlassButton
                    type="button"
                    disabled={
                      !personalizationForm.role || !personalizationForm.field
                    }
                    onClick={() => goStep("qualification", 1)}
                    className="w-full py-2.5 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45"
                  >
                    Continue
                    <ArrowRight size={15} />
                  </GlassButton>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSkipPersonalization}
                    className="w-full py-1.5 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    {loading ? "Finalizing account..." : "Skip for now"}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {signupStep === "qualification" && (
            <motion.div
              key="step-qualification"
              custom={stepDir}
              variants={slideVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="mb-4 text-left">
                <button
                  type="button"
                  onClick={() => goStep("role-field", -1)}
                  className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase hover:text-accent mb-2 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={12} /> Back
                </button>
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 bg-accent-soft border border-accent/25 text-accent rounded-xl flex items-center justify-center shrink-0">
                    <GraduationCap size={18} />
                  </div>
                  <div>
                    <h1 className="text-lg font-black text-text-primary tracking-tight">
                      Qualification Level
                    </h1>
                    <p className="text-text-muted text-[11px] font-medium">
                      Calibrates mathematical & technical depth.
                    </p>
                  </div>
                </div>
              </header>

              <form className="space-y-4" onSubmit={handleFinishPersonalize}>
                <div className="space-y-1.5">
                  {PERSONALIZATION_QUALIFICATIONS.map((qual) => {
                    const active = personalizationForm.qualification === qual;
                    return (
                      <button
                        key={qual}
                        type="button"
                        onClick={() =>
                          setPersonalizationField("qualification", qual)
                        }
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                          active
                            ? "bg-accent-soft border-accent text-accent"
                            : "bg-surface-elevated border-border-subtle text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        <span>{qual}</span>
                        {active && <Check size={14} className="text-accent" />}
                      </button>
                    );
                  })}
                </div>

                {error ? (
                  <p className="text-xs text-rose-500 font-semibold">{error}</p>
                ) : null}

                <div className="pt-1 space-y-2">
                  <GlassButton
                    type="submit"
                    disabled={loading || !personalizationForm.qualification}
                    className="w-full py-2.5 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45"
                  >
                    {loading ? "Personalizing..." : "Finish & Personalize"}
                    <CheckCircle2 size={15} />
                  </GlassButton>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSkipPersonalization}
                    className="w-full py-1.5 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    Skip for now
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {signupStep === "calibrating" && (
            <motion.div
              key="step-calibrating"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="py-6 px-1 flex flex-col items-center text-center space-y-5"
            >
              {/* Concentric Terracotta Pulse Rings + Monogram */}
              <div className="relative w-20 h-20 flex items-center justify-center">
                <motion.span
                  animate={{ scale: [1, 1.55], opacity: [0.45, 0] }}
                  transition={{
                    duration: 1.8,
                    repeat: Infinity,
                    ease: "easeOut",
                  }}
                  className="absolute inset-2 rounded-full border-2 border-accent"
                />
                <motion.span
                  animate={{ scale: [1, 1.85], opacity: [0.3, 0] }}
                  transition={{
                    duration: 1.8,
                    delay: 0.45,
                    repeat: Infinity,
                    ease: "easeOut",
                  }}
                  className="absolute inset-2 rounded-full border border-accent"
                />
                <div className="relative w-12 h-12 rounded-2xl bg-accent text-accent-fg font-black text-lg flex items-center justify-center shadow-lg shadow-accent/25">
                  N
                </div>
              </div>

              <div className="space-y-1">
                <h2 className="text-lg font-bold text-text-primary tracking-tight">
                  Finalizing & Personalizing RAG
                </h2>
                <p className="text-xs text-text-muted">
                  Preparing your private AI workspace...
                </p>
              </div>

              {/* Animated Progress Track */}
              <div className="w-full h-1.5 rounded-full bg-surface-elevated overflow-hidden">
                <motion.div
                  className="h-full bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] rounded-full"
                  initial={{ width: "8%" }}
                  animate={{
                    width:
                      calibrationStage === 0
                        ? "28%"
                        : calibrationStage === 1
                        ? "56%"
                        : calibrationStage === 2
                        ? "84%"
                        : "100%",
                  }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                />
              </div>

              {/* Sequential Animated Checklist */}
              <div className="w-full space-y-2.5 text-left text-xs font-mono">
                {[
                  "Securing encrypted workspace vault",
                  `Indexing domain context (${resolvedFieldDisplay})`,
                  `Calibrating RAG response depth (${resolvedQualDisplay})`,
                  "Launching your private AI workspace...",
                ].map((label, idx) => {
                  const isCompleted = calibrationStage > idx;
                  const isCurrent = calibrationStage === idx;
                  return (
                    <motion.div
                      key={label}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{
                        opacity: calibrationStage >= idx ? 1 : 0.3,
                        y: 0,
                      }}
                      transition={{ duration: 0.25, delay: idx * 0.08 }}
                      className={`flex items-center gap-2 ${
                        isCompleted
                          ? "text-emerald-600 dark:text-emerald-400"
                          : isCurrent
                          ? "text-text-primary font-semibold"
                          : "text-text-muted"
                      }`}
                    >
                      <span className="w-4 h-4 flex items-center justify-center shrink-0">
                        {isCompleted ? (
                          <Check size={13} strokeWidth={2.5} />
                        ) : isCurrent ? (
                          <Loader2 size={12} className="animate-spin text-accent" />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-border-subtle" />
                        )}
                      </span>
                      <span className="truncate">{label}</span>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

export default SignupForm;
