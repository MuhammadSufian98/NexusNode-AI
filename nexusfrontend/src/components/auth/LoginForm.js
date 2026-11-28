"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Eye, EyeOff, ArrowRight, Mail, Lock, Fingerprint } from "lucide-react";
import GlassButton from "@/components/Button";
import { useAuth } from "@/store/authStore";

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
  } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await login();
    if (ok) {
      router.push("/dashboard");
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
      <div className="w-full max-w-88 p-6 lg:p-8 bg-surface/85 backdrop-blur-xl border border-border-subtle shadow-2xl rounded-[2.5rem]">
        <header className="mb-6">
          <div className="w-10 h-10 bg-accent text-accent-fg rounded-xl flex items-center justify-center mb-3 shadow-md shadow-accent/20">
            <Fingerprint size={22} />
          </div>
          <h1 className="text-2xl font-black text-text-primary tracking-tight">
            System Login
          </h1>
          <p className="text-text-muted text-[13px] font-medium leading-tight mt-1">
            Access decentralized neural nodes.
          </p>
        </header>

        <form className="space-y-3.5" onSubmit={handleSubmit}>
          <LoginFormInput
            icon={<Mail size={15} />}
            label="Node ID"
            placeholder="admin@nexus.ai"
            value={loginForm.email}
            onChange={(e) => setLoginField("email", e.target.value)}
          />
          <LoginFormInput
            icon={<Lock size={15} />}
            label="Access Key"
            placeholder="••••••••"
            type={loginShowPass ? "text" : "password"}
            isPassword
            showPass={loginShowPass}
            onTogglePass={toggleLoginPass}
            value={loginForm.password}
            onChange={(e) => setLoginField("password", e.target.value)}
          />
          {error ? (
            <p className="text-xs text-rose-500 font-semibold">{error}</p>
          ) : null}
          <GlassButton
            type="submit"
            className="w-full py-3 bg-linear-to-r from-[var(--color-accent)] to-[var(--color-accent-secondary)] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all shadow-md shadow-accent/20 mt-4 group cursor-pointer"
          >
            {loading ? "Connecting..." : "Connect"}
            <ArrowRight
              size={16}
              className="group-hover:translate-x-1 transition-transform"
            />
          </GlassButton>
        </form>

        <div className="mt-6 pt-5 border-t border-border-subtle flex flex-col items-center">
          <button
            onClick={() => switchView("signup")}
            className="group text-text-muted font-bold text-[10px] uppercase tracking-widest cursor-pointer"
          >
            New Operator?
            <span className="text-accent group-hover:underline ml-1">
              Initialize
            </span>
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default LoginForm;
