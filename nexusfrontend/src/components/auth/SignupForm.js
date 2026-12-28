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
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import GlassButton from "@/components/Button";
import { useAuth } from "@/store/authStore";
import {
  checkUsernameAvailability,
  parseSignupError,
  verifySignupOtp,
} from "@/services/authApi";
import {
  PERSONALIZATION_ROLES,
  PERSONALIZATION_FIELDS,
  PERSONALIZATION_QUALIFICATIONS,
} from "@/lib/personalizationOptions";

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;

function evaluatePassword(password = "") {
  const len = password.length;
  const hasMinLength = len >= PASSWORD_MIN_LENGTH;
  const withinMaxLength = len <= PASSWORD_MAX_LENGTH;
  const isLengthValid = hasMinLength && withinMaxLength;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  let score = 0;
  if (hasMinLength) score += 1;
  if (len >= 12) score += 1;
  if ((hasUpper && hasLower) || (hasNumber && hasSymbol)) score += 1;
  if ((hasUpper || hasLower) && hasNumber && hasSymbol) score += 1;

  const strengthLabel = !len
    ? ""
    : !isLengthValid
    ? len > PASSWORD_MAX_LENGTH
      ? "Too long"
      : "Too short"
    : score >= 4
    ? "Strong"
    : score >= 2
    ? "Good"
    : "Fair";

  return {
    len,
    hasMinLength,
    withinMaxLength,
    isLengthValid,
    score: isLengthValid ? Math.max(1, Math.min(3, score >= 4 ? 3 : score >= 2 ? 2 : 1)) : 0,
    strengthLabel,
  };
}

const SignupErrorBanner = ({
  errorObj,
  fallbackText,
  currentStep,
  onSwitchToLogin,
  onGoStep,
  onRetry,
  retrying = false,
}) => {
  const message = errorObj?.message || fallbackText;
  if (!message) return null;

  const fieldErrorEntries = Object.entries(errorObj?.fieldErrors || {}).filter(
    ([, msg]) => Boolean(msg) && msg !== message
  );
  const isConflict = Boolean(errorObj?.isConflict || errorObj?.status === 409);
  const isEmailConflict = Boolean(
    errorObj?.isEmailConflict ||
      (isConflict && /email|account/i.test(message))
  );
  const isUsernameConflict = Boolean(
    errorObj?.isUsernameConflict ||
      (isConflict && /username/i.test(message))
  );
  const isMailFailure = Boolean(
    errorObj?.isMailFailure ||
      (errorObj?.status === 503 && errorObj?.code === "EMAIL_DELIVERY_FAILED")
  );
  const isOtpError = Boolean(errorObj?.isOtpError);
  const canRetry = Boolean((errorObj?.retryable || isMailFailure) && onRetry);

  const toneClasses = isMailFailure || errorObj?.isRateLimit
    ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
    : "bg-rose-500/10 border-rose-500/30 text-rose-400";

  return (
    <div
      role="alert"
      className={`rounded-xl border px-3 py-2.5 text-xs space-y-1.5 transition-opacity duration-200 ${toneClasses}`}
    >
      <div className="flex items-start gap-2">
        <AlertCircle size={14} className="shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold leading-snug">{message}</p>

          {fieldErrorEntries.length > 0 && (
            <ul className="space-y-0.5 text-[11px] opacity-90 list-disc pl-4">
              {fieldErrorEntries.map(([field, msg]) => (
                <li key={field}>{msg}</li>
              ))}
            </ul>
          )}

          {(isEmailConflict || isUsernameConflict || isOtpError || canRetry) && (
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              {isEmailConflict && onSwitchToLogin && (
                <button
                  type="button"
                  onClick={onSwitchToLogin}
                  className="font-bold underline underline-offset-2 text-accent hover:opacity-85 transition-opacity cursor-pointer"
                >
                  Sign in instead
                </button>
              )}

              {isUsernameConflict && currentStep !== "register" && onGoStep && (
                <button
                  type="button"
                  onClick={() => onGoStep("register", -1)}
                  className="font-bold underline underline-offset-2 hover:opacity-85 transition-opacity cursor-pointer"
                >
                  Edit username
                </button>
              )}

              {isOtpError && currentStep !== "verify" && onGoStep && (
                <button
                  type="button"
                  onClick={() => onGoStep("verify", -1)}
                  className="font-bold underline underline-offset-2 hover:opacity-85 transition-opacity cursor-pointer"
                >
                  Verify email again
                </button>
              )}

              {canRetry && (
                <button
                  type="button"
                  disabled={retrying}
                  onClick={onRetry}
                  className="inline-flex items-center gap-1 font-bold underline underline-offset-2 hover:opacity-85 transition-opacity cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={11} className={retrying ? "animate-spin" : ""} />
                  {retrying ? "Retrying..." : "Try again"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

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
  hasError = false,
  autoComplete,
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
        autoComplete={autoComplete}
        aria-invalid={hasError || undefined}
        className={`w-full bg-surface-elevated border rounded-xl py-2.5 pl-10 pr-10 text-sm text-text-primary placeholder:text-text-muted outline-none focus:ring-2 transition-[border-color,box-shadow] duration-150 ${
          hasError
            ? "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/20"
            : "border-border-subtle focus:border-accent focus:ring-accent-soft"
        }`}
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
    signupOtpVerified,
    verificationCode,
    loading,
    error,
    signupError,
    requestVerificationCode,
    verifyAndRegister,
    setSignupStep,
    setSignupField,
    setSignupOtpVerified,
    setPersonalizationField,
    setVerificationDigit,
    toggleSignupPass,
    clearError,
  } = useAuth();

  const [stepDir, setStepDir] = useState(1);
  const [usernameStatus, setUsernameStatus] = useState("idle"); // idle | checking | available | taken | invalid
  const [usernameMessage, setUsernameMessage] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [calibrationStage, setCalibrationStage] = useState(0);
  const [passwordTouched, setPasswordTouched] = useState(false);

  // Step 2 real OTP verification states
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpErrorObj, setOtpErrorObj] = useState(null);
  const [otpShakeKey, setOtpShakeKey] = useState(0);

  const cleanUsername = String(signupForm.username || "").trim().toLowerCase();
  const usernameFormatValid = USERNAME_REGEX.test(cleanUsername);
  const effectiveUsernameStatus =
    cleanUsername.length === 0
      ? "idle"
      : !usernameFormatValid
      ? "invalid"
      : usernameStatus;

  const passwordCheck = evaluatePassword(signupForm.password);
  const showPasswordFeedback =
    passwordTouched || passwordCheck.len > 0;

  // Debounced 350ms username availability check
  useEffect(() => {
    if (!usernameFormatValid) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!cancelled) {
        setUsernameStatus("checking");
        setUsernameMessage("");
      }
      try {
        const res = await checkUsernameAvailability(cleanUsername);
        if (cancelled) return;
        const available =
          typeof res?.available === "boolean"
            ? res.available
            : !res?.taken && !res?.exists;
        setUsernameStatus(available ? "available" : "taken");
        setUsernameMessage(available ? "" : res?.message || "Already taken");
      } catch {
        if (!cancelled) {
          setUsernameStatus("idle");
          setUsernameMessage("");
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleanUsername, usernameFormatValid]);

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
      setOtpErrorObj(null);
      setStepDir(direction);
      setSignupStep(nextStep);
    },
    [clearError, setSignupStep]
  );

  const handleRequestOtp = useCallback(async () => {
    setPasswordTouched(true);
    if (!usernameFormatValid || effectiveUsernameStatus === "taken") return;
    if (!passwordCheck.isLengthValid) return;

    setOtpErrorObj(null);
    const ok = await requestVerificationCode();
    if (ok) {
      setStepDir(1);
      setResendCooldown(60);
    }
  }, [
    usernameFormatValid,
    effectiveUsernameStatus,
    passwordCheck.isLengthValid,
    requestVerificationCode,
  ]);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    await handleRequestOtp();
  };

  const submitOtpVerification = useCallback(
    async (codeToVerify) => {
      if (otpVerifying || signupOtpVerified || codeToVerify.length < 6) return;
      setOtpVerifying(true);
      setOtpErrorObj(null);
      clearError();

      try {
        await verifySignupOtp({
          email: String(signupForm.email || "").trim().toLowerCase(),
          code: codeToVerify,
        });
        setSignupOtpVerified(true);
        setTimeout(() => {
          goStep("role-field", 1);
        }, 300);
      } catch (err) {
        const parsed = parseSignupError(
          err,
          "Invalid or expired verification code."
        );
        setOtpErrorObj(parsed);
        setSignupOtpVerified(false);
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
      signupOtpVerified,
      signupForm.email,
      clearError,
      goStep,
      setSignupOtpVerified,
      setVerificationDigit,
    ]
  );

  const handleVerifySubmit = (e) => {
    e.preventDefault();
    if (signupOtpVerified) {
      goStep("role-field", 1);
      return;
    }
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

  const handleResendCode = useCallback(async () => {
    setOtpErrorObj(null);
    clearError();
    const ok = await requestVerificationCode();
    if (ok) {
      setResendCooldown(60);
    }
  }, [clearError, requestVerificationCode]);

  const onCodeChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    if (otpErrorObj) setOtpErrorObj(null);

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
                  autoComplete="name"
                  value={signupForm.alias}
                  onChange={(e) => setSignupField("alias", e.target.value)}
                />

                <SignupFormInput
                  icon={<AtSign size={15} />}
                  label="User ID (Username)"
                  placeholder="alex_mercer"
                  autoComplete="username"
                  value={signupForm.username}
                  hasError={
                    effectiveUsernameStatus === "taken" ||
                    effectiveUsernameStatus === "invalid"
                  }
                  onChange={(e) =>
                    setSignupField(
                      "username",
                      e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "")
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
                    ) : effectiveUsernameStatus === "invalid" ? (
                      <span className="text-[10px] font-mono font-semibold text-rose-400">
                        3–24 chars (a–z, 0–9, _)
                      </span>
                    ) : effectiveUsernameStatus === "taken" ? (
                      <span className="text-[10px] font-mono font-semibold text-rose-400 truncate max-w-[155px]">
                        {usernameMessage || "Already taken"}
                      </span>
                    ) : null
                  }
                />

                <SignupFormInput
                  icon={<Mail size={15} />}
                  label="Email"
                  type="email"
                  autoComplete="email"
                  placeholder="hello@nexus.ai"
                  hasError={Boolean(signupError?.isEmailConflict)}
                  value={signupForm.email}
                  onChange={(e) => setSignupField("email", e.target.value)}
                />

                <div className="space-y-1.5">
                  <SignupFormInput
                    icon={<Lock size={15} />}
                    label="Password"
                    placeholder="••••••••"
                    autoComplete="new-password"
                    type={signupShowPass ? "text" : "password"}
                    isPassword
                    showPass={signupShowPass}
                    onTogglePass={toggleSignupPass}
                    hasError={showPasswordFeedback && !passwordCheck.isLengthValid}
                    value={signupForm.password}
                    onChange={(e) => {
                      if (!passwordTouched) setPasswordTouched(true);
                      setSignupField("password", e.target.value);
                    }}
                    rightBadge={
                      showPasswordFeedback && passwordCheck.strengthLabel ? (
                        <span
                          className={`text-[10px] font-mono font-semibold ${
                            !passwordCheck.isLengthValid
                              ? "text-rose-400"
                              : passwordCheck.score === 3
                              ? "text-emerald-500"
                              : passwordCheck.score === 2
                              ? "text-amber-400"
                              : "text-text-muted"
                          }`}
                        >
                          {passwordCheck.strengthLabel}
                        </span>
                      ) : null
                    }
                  />

                  {showPasswordFeedback && (
                    <div className="space-y-1 px-0.5">
                      <div className="flex items-center gap-1" aria-hidden="true">
                        {[1, 2, 3].map((segment) => (
                          <span
                            key={segment}
                            className={`h-1 flex-1 rounded-full transition-colors duration-200 ${
                              !passwordCheck.isLengthValid
                                ? segment === 1
                                  ? "bg-rose-500/70"
                                  : "bg-border-subtle"
                                : segment <= passwordCheck.score
                                ? passwordCheck.score === 3
                                  ? "bg-emerald-500"
                                  : passwordCheck.score === 2
                                  ? "bg-amber-400"
                                  : "bg-accent"
                                : "bg-border-subtle"
                            }`}
                          />
                        ))}
                      </div>
                      <p
                        className={`flex items-center gap-1 text-[10px] font-mono ${
                          passwordCheck.isLengthValid
                            ? "text-emerald-500"
                            : "text-rose-400"
                        }`}
                      >
                        {passwordCheck.isLengthValid ? (
                          <Check size={11} className="shrink-0" />
                        ) : (
                          <AlertCircle size={11} className="shrink-0" />
                        )}
                        <span>
                          {!passwordCheck.withinMaxLength
                            ? `Max ${PASSWORD_MAX_LENGTH} characters (${passwordCheck.len}/${PASSWORD_MAX_LENGTH})`
                            : passwordCheck.hasMinLength
                            ? `8–128 characters (${passwordCheck.len})`
                            : `At least ${PASSWORD_MIN_LENGTH} characters (${passwordCheck.len}/${PASSWORD_MIN_LENGTH})`}
                        </span>
                      </p>
                    </div>
                  )}
                </div>

                <SignupErrorBanner
                  errorObj={signupError}
                  fallbackText={error}
                  currentStep="register"
                  onSwitchToLogin={onSwitchToLogin}
                  onGoStep={goStep}
                  onRetry={handleRequestOtp}
                  retrying={loading}
                />

                <GlassButton
                  type="submit"
                  disabled={
                    loading ||
                    effectiveUsernameStatus === "taken" ||
                    effectiveUsernameStatus === "invalid" ||
                    !passwordCheck.isLengthValid
                  }
                  className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.97] transition-[transform,opacity] duration-150 ease-out shadow-md shadow-accent/20 mt-3 cursor-pointer disabled:opacity-50"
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
                  {signupOtpVerified && (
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
                      disabled={otpVerifying || signupOtpVerified}
                      onChange={(e) => onCodeChange(i, e.target.value)}
                      onKeyDown={(e) => onCodeKeyDown(i, e)}
                      className={`w-full h-12 text-center text-lg font-bold rounded-xl outline-none transition-[border-color,box-shadow,background-color] duration-150 ${
                        otpErrorObj
                          ? "bg-rose-500/5 text-text-primary border border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                          : signupOtpVerified
                          ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/40"
                          : "bg-surface-elevated text-text-primary border border-border-subtle focus:border-accent focus:ring-2 focus:ring-accent-soft"
                      }`}
                    />
                  ))}
                </motion.div>

                <SignupErrorBanner
                  errorObj={otpErrorObj || signupError}
                  fallbackText={error}
                  currentStep="verify"
                  onSwitchToLogin={onSwitchToLogin}
                  onGoStep={goStep}
                  onRetry={handleResendCode}
                  retrying={loading}
                />

                <GlassButton
                  type="submit"
                  disabled={
                    otpVerifying ||
                    (!signupOtpVerified && verificationCode.join("").length < 6)
                  }
                  className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.97] transition-[transform,opacity] duration-150 ease-out shadow-md shadow-accent/20 cursor-pointer disabled:opacity-50"
                >
                  {otpVerifying ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : signupOtpVerified ? (
                    <>
                      <span>Continue</span>
                      <ArrowRight size={16} />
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
                  onClick={handleResendCode}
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
                <button
                  type="button"
                  onClick={() => goStep("verify", -1)}
                  className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase hover:text-accent mb-2 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={12} /> Back
                </button>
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

                <SignupErrorBanner
                  errorObj={signupError}
                  fallbackText={error}
                  currentStep="role-field"
                  onSwitchToLogin={onSwitchToLogin}
                  onGoStep={goStep}
                  onRetry={handleSkipPersonalization}
                  retrying={loading}
                />

                <div className="pt-1 space-y-2">
                  <GlassButton
                    type="button"
                    disabled={
                      !personalizationForm.role || !personalizationForm.field
                    }
                    onClick={() => goStep("qualification", 1)}
                    className="w-full py-2.5 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.97] transition-[transform,opacity] duration-150 ease-out cursor-pointer disabled:opacity-45"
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

                <SignupErrorBanner
                  errorObj={signupError}
                  fallbackText={error}
                  currentStep="qualification"
                  onSwitchToLogin={onSwitchToLogin}
                  onGoStep={goStep}
                  onRetry={() =>
                    verifyAndRegister({
                      ...personalizationForm,
                      isComplete: true,
                    }).then((ok) => {
                      if (ok) {
                        setCalibrationStage(0);
                        goStep("calibrating", 1);
                      }
                    })
                  }
                  retrying={loading}
                />

                <div className="pt-1 space-y-2">
                  <GlassButton
                    type="submit"
                    disabled={loading || !personalizationForm.qualification}
                    className="w-full py-2.5 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.97] transition-[transform,opacity] duration-150 ease-out cursor-pointer disabled:opacity-45"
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
