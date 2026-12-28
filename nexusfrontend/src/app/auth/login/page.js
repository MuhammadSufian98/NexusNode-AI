"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/store/authStore";
import Image from "next/image";
import Link from "next/link";
import LoginForm from "@/components/auth/LoginForm";
import SignupForm from "@/components/auth/SignupForm";
import { CheckCircle2 } from "lucide-react";

const AuthViewSync = ({ authView, switchView }) => {
  const searchParams = useSearchParams();
  useEffect(() => {
    const liveParams =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : searchParams;
    const modeParam = (liveParams.get("mode") || "").toLowerCase();
    const viewParam = (liveParams.get("view") || "").toLowerCase();
    const wantsSignup = modeParam === "signup" || viewParam === "signup";
    const targetView = wantsSignup ? "signup" : "login";

    if (targetView !== authView) {
      switchView(targetView);
    } else if (wantsSignup && viewParam === "signup" && modeParam !== "signup") {
      // Normalize legacy ?view=signup to canonical ?mode=signup
      switchView("signup");
    }
  }, [searchParams, authView, switchView]);
  return null;
};

const AuthPage = () => {
  const { authView, switchView } = useAuth();

  return (
    <div className="auth-page-root relative h-screen max-h-screen w-full bg-canvas text-text-primary overflow-hidden flex flex-col transition-colors duration-200">
      <Suspense fallback={null}>
        <AuthViewSync authView={authView} switchView={switchView} />
      </Suspense>
      {/* --- LIGHTWEIGHT CSS NEURAL MESH BACKGROUND --- */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <div className="absolute top-[-10%] left-[-10%] w-[45%] h-[45%] bg-[var(--color-accent)]/15 blur-[120px] rounded-full" />
        <div className="absolute top-0 right-[-10%] w-[35%] h-[35%] bg-[var(--color-accent-secondary)]/15 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] left-[25%] w-[40%] h-[40%] bg-[var(--color-accent)]/10 blur-[140px] rounded-full" />
        <div
          className="absolute inset-0 opacity-[0.25]"
          style={{
            backgroundImage: `radial-gradient(var(--color-border-subtle) 1px, transparent 1px)`,
            backgroundSize: "24px 24px",
          }}
        />
      </div>

      {/* --- ADAPTIVE LOGO --- */}
      <div className="absolute top-4 left-4 lg:top-6 lg:left-6 z-50">
        <Link
          href="/"
          className="flex items-center gap-2 group px-2.5 py-1.5 rounded-xl border border-border-subtle bg-surface/80 backdrop-blur-md shadow-sm transition-all duration-300"
        >
          <div className="relative w-6 h-6 md:w-7 md:h-7 group-hover:rotate-12 transition-transform duration-500">
            <Image
              src="/favicon/logo.png"
              alt="NexusNode AI Logo"
              fill
              sizes="40px"
              className="object-contain"
              priority
            />
          </div>
          <span className="text-xs md:text-sm font-black tracking-tight text-text-primary">
            NexusNode<span className="text-accent">AI</span>
          </span>
        </Link>
      </div>

      <AnimatePresence mode="wait">
        {authView === "login" ? (
          <motion.div
            key="login-scene"
            className="flex h-full w-full relative z-10"
          >
            <LoginForm />

            {/* CONTENT SIDE */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
              className="hidden lg:flex lg:w-1/2 relative items-center justify-center overflow-hidden bg-surface-elevated border-l border-border-subtle"
            >
              <AnimatedBackground />
              <ContentCarousel mode="login" />
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            key="signup-scene"
            className="flex h-full w-full flex-row-reverse relative z-10"
          >
            <SignupForm onSwitchToLogin={() => switchView("login")} />

            {/* CONTENT SIDE */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
              className="hidden lg:flex lg:w-1/2 relative items-center justify-center overflow-hidden bg-surface-elevated border-r border-border-subtle"
            >
              <AnimatedBackground />
              <ContentCarousel mode="signup" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* --- SUPPORTING COMPONENTS --- */

const AnimatedBackground = () => (
  <>
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="absolute top-[-10%] right-[-10%] w-[70%] h-[70%] bg-[var(--color-accent)]/15 blur-[100px] rounded-full animate-pulse" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[50%] h-[50%] bg-[var(--color-accent-secondary)]/10 blur-[80px] rounded-full animate-pulse" />
    </div>
    <div
      className="absolute inset-0 opacity-10 pointer-events-none"
      style={{
        backgroundImage: "radial-gradient(var(--color-border-subtle) 1.2px, transparent 1.2px)",
        backgroundSize: "28px 28px",
      }}
    />
  </>
);

const ContentCarousel = ({ mode }) => {
  const [activeStep, setActiveStep] = useState(0);
  const steps =
    mode === "login"
      ? ["Neural Monitoring", "Path Optimization", "Auto Scaling"]
      : ["Zero-Trust Privacy", "Global Nodes", "Edge Compute"];

  useEffect(() => {
    const timer = setInterval(
      () => setActiveStep((prev) => (prev + 1) % steps.length),
      4000,
    );
    return () => clearInterval(timer);
  }, [steps.length]);

  return (
    <div className="relative z-10 max-w-xs text-center px-4">
      <motion.div
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        className="mx-auto mb-4 w-16 h-16 rounded-2xl bg-surface border border-border-subtle shadow-md flex items-center justify-center"
      >
        <CheckCircle2 className="text-accent" size={28} />
      </motion.div>
      <div className="min-h-25">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeStep}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <h2 className="text-xl font-bold text-text-primary mb-2">
              {steps[activeStep]}
            </h2>
            <p className="text-text-muted text-sm leading-relaxed">
              Encrypted agent communication protocols.
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="flex justify-center gap-1.5 mt-4">
        {steps.map((_, i) => (
          <div
            key={i}
            className="h-1 bg-border-subtle rounded-full w-8 relative overflow-hidden"
          >
            {activeStep === i && (
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: "100%" }}
                transition={{ duration: 4, ease: "linear" }}
                className="h-full bg-accent absolute left-0"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default AuthPage;
