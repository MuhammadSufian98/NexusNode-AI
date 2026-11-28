"use client";

import { useRef } from "react";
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
} from "lucide-react";
import GlassButton from "@/components/Button";
import { useAuth } from "@/store/authStore";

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
}) => (
  <div className="space-y-1">
    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted ml-0.5">
      {label}
    </label>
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
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors z-10"
        >
          {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      )}
    </div>
  </div>
);

const SignupForm = ({ onSwitchToLogin }) => {
  const router = useRouter();
  const inputRefs = useRef([]);
  const {
    signupStep,
    signupForm,
    signupShowPass,
    verificationCode,
    loading,
    error,
    requestVerificationCode,
    verifyAndRegister,
    setSignupStep,
    setSignupField,
    setVerificationDigit,
    toggleSignupPass,
  } = useAuth();

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    await requestVerificationCode();
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    const ok = await verifyAndRegister();
    if (ok) {
      router.push("/dashboard");
    }
  };

  const onCodeChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    setVerificationDigit(index, value.slice(-1));

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const onCodeKeyDown = (index, e) => {
    if (e.key === "Backspace" && !verificationCode[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  return (
    <motion.div
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
      className="w-full lg:w-1/2 flex items-center justify-center p-4 overflow-hidden"
    >
      <AnimatePresence mode="wait">
        {signupStep === "register" ? (
          <motion.div
            key="register-fields"
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -20, opacity: 0 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
            className="w-full max-w-88 p-6 lg:p-8 bg-surface/85 backdrop-blur-xl border border-border-subtle shadow-2xl rounded-[2.5rem]"
          >
            <header className="mb-6 text-left">
              <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center mb-3 shadow-md shadow-accent/20">
                <Zap size={22} />
              </div>
              <h1 className="text-2xl font-black text-text-primary tracking-tight">
                Create Node
              </h1>
              <p className="text-text-muted text-[13px] font-medium leading-tight mt-1">
                Join the orchestration network.
              </p>
            </header>

            <form className="space-y-3.5" onSubmit={handleRegisterSubmit}>
              <SignupFormInput
                icon={<User size={15} />}
                label="Alias"
                placeholder="Nexus_01"
                value={signupForm.alias}
                onChange={(e) => setSignupField("alias", e.target.value)}
              />
              <SignupFormInput
                icon={<Mail size={15} />}
                label="Neural Mail"
                placeholder="hello@nexus.ai"
                value={signupForm.email}
                onChange={(e) => setSignupField("email", e.target.value)}
              />
              <SignupFormInput
                icon={<Lock size={15} />}
                label="Master Key"
                placeholder="••••••••"
                type={signupShowPass ? "text" : "password"}
                isPassword
                showPass={signupShowPass}
                onTogglePass={toggleSignupPass}
                value={signupForm.password}
                onChange={(e) => setSignupField("password", e.target.value)}
              />
              <GlassButton
                type="submit"
                className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 mt-4 group cursor-pointer"
              >
                {loading ? "Sending Code..." : "Register"}{" "}
                <Zap
                  size={16}
                  className="group-hover:rotate-12 transition-transform"
                />
              </GlassButton>
              {error ? (
                <p className="text-xs text-rose-500 font-semibold">{error}</p>
              ) : null}
            </form>

            <div className="mt-6 pt-5 border-t border-border-subtle flex flex-col items-center">
              <button
                onClick={onSwitchToLogin}
                className="group text-text-muted font-bold text-[10px] uppercase tracking-widest cursor-pointer"
              >
                Existing User?{" "}
                <span className="text-accent group-hover:underline ml-1">
                  Resume
                </span>
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="verify-fields"
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -20, opacity: 0 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
            className="w-full max-w-88 p-6 lg:p-8 bg-surface/85 backdrop-blur-xl border border-border-subtle shadow-2xl rounded-[2.5rem]"
          >
            <header className="mb-6 text-left">
              <button
                onClick={() => setSignupStep("register")}
                className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase hover:text-accent mb-2 transition-colors cursor-pointer"
              >
                <ChevronLeft size={12} /> Back
              </button>
              <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center mb-3 shadow-md shadow-accent/20">
                <ShieldCheck size={22} />
              </div>
              <h1 className="text-2xl font-black text-text-primary tracking-tight">
                Verify Identity
              </h1>
              <p className="text-text-muted text-[13px] font-medium leading-tight mt-1">
                A neural code was sent to {signupForm.email || "your mail"}.
              </p>
            </header>

            <form className="space-y-6" onSubmit={handleVerifySubmit}>
              <div className="flex justify-between gap-2">
                {verificationCode.map((val, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      inputRefs.current[i] = el;
                    }}
                    type="text"
                    maxLength={1}
                    value={val}
                    onChange={(e) => onCodeChange(i, e.target.value)}
                    onKeyDown={(e) => onCodeKeyDown(i, e)}
                    className="w-full h-12 text-center text-lg font-bold bg-surface-elevated text-text-primary border border-border-subtle rounded-xl focus:border-accent focus:ring-2 focus:ring-accent-soft outline-none transition-all"
                  />
                ))}
              </div>
              <GlassButton
                type="submit"
                className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 group cursor-pointer"
              >
                {loading ? "Authorizing..." : "Authorize Node"}{" "}
                <CheckCircle2
                  size={16}
                  className="group-hover:scale-110 transition-transform"
                />
              </GlassButton>
              {error ? (
                <p className="text-xs text-rose-500 font-semibold">{error}</p>
              ) : null}
            </form>

            <div className="mt-6 pt-5 border-t border-border-subtle flex flex-col items-center">
              <p className="text-text-muted font-bold text-[10px] uppercase tracking-widest">
                Didn&apos;t receive code?{" "}
                <button className="text-accent hover:underline ml-1 cursor-pointer">
                  Resend
                </button>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default SignupForm;
