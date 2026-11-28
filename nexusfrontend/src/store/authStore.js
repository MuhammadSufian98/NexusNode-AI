"use client";

import { create } from "zustand";
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  verifyEmailOtp,
} from "@/services/authApi";

const defaultLoginForm = {
  email: "",
  password: "",
};

const defaultSignupForm = {
  alias: "",
  email: "",
  password: "",
};

const defaultOtp = ["", "", "", "", "", ""];

const setSessionMarker = () => {
  if (typeof document === "undefined") return;
  const secureAttr =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `nn_session=1; Path=/; Max-Age=604800; SameSite=Lax${secureAttr}`;
};

const clearSessionMarker = () => {
  if (typeof document === "undefined") return;
  const secureAttr =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `nn_session=; Path=/; Max-Age=0; SameSite=Lax${secureAttr}`;
};

export const DEFAULT_QUOTA = {
  plan: "Standard Plan",
  resetDate: "Dec 1, 2026",
  tokens: {
    used: 42500,
    limit: 100000,
    percent: 43,
  },
  storage: {
    usedMB: 18.4,
    limitMB: 50.0,
    percent: 37,
  },
  documents: {
    used: 6,
    limit: 20,
    percent: 30,
  },
};

export function normalizeQuota(rawQuota, prevQuota = DEFAULT_QUOTA) {
  if (!rawQuota) return prevQuota;

  const tokensUsed =
    rawQuota.tokens?.used ??
    rawQuota.tokensUsed ??
    rawQuota.usedTokens ??
    rawQuota.used_tokens ??
    prevQuota.tokens.used;
  const tokensLimit =
    rawQuota.tokens?.limit ??
    rawQuota.tokensLimit ??
    rawQuota.totalTokens ??
    rawQuota.total_tokens ??
    prevQuota.tokens.limit;
  const tokensPercent =
    tokensLimit > 0
      ? Math.min(100, Math.round((Number(tokensUsed) / Number(tokensLimit)) * 100))
      : 0;

  const storageUsedMB =
    rawQuota.storage?.usedMB ??
    rawQuota.storage?.used ??
    rawQuota.storageUsedMB ??
    rawQuota.storageUsed ??
    prevQuota.storage.usedMB;
  const storageLimitMB =
    rawQuota.storage?.limitMB ??
    rawQuota.storage?.limit ??
    rawQuota.storageLimitMB ??
    rawQuota.storageLimit ??
    prevQuota.storage.limitMB;
  const storagePercent =
    storageLimitMB > 0
      ? Math.min(
          100,
          Math.round((Number(storageUsedMB) / Number(storageLimitMB)) * 100)
        )
      : 0;

  const docsUsed =
    rawQuota.documents?.used ??
    rawQuota.documents?.count ??
    rawQuota.docsUsed ??
    rawQuota.indexedPdfs ??
    prevQuota.documents.used;
  const docsLimit =
    rawQuota.documents?.limit ??
    rawQuota.documents?.total ??
    rawQuota.docsLimit ??
    prevQuota.documents.limit;
  const docsPercent =
    docsLimit > 0
      ? Math.min(100, Math.round((Number(docsUsed) / Number(docsLimit)) * 100))
      : 0;

  return {
    plan:
      rawQuota.plan ||
      rawQuota.planTier ||
      rawQuota.tier ||
      rawQuota.plan_tier ||
      prevQuota.plan,
    resetDate:
      rawQuota.resetDate ||
      rawQuota.resetsAt ||
      rawQuota.reset_date ||
      prevQuota.resetDate,
    tokens: {
      used: Number(tokensUsed) || 0,
      limit: Number(tokensLimit) || 100000,
      percent: tokensPercent,
    },
    storage: {
      usedMB: Number(Number(storageUsedMB).toFixed(1)) || 0,
      limitMB: Number(Number(storageLimitMB).toFixed(1)) || 50,
      percent: storagePercent,
    },
    documents: {
      used: Number(docsUsed) || 0,
      limit: Number(docsLimit) || 20,
      percent: docsPercent,
    },
  };
}

export const useAuth = create((set, get) => ({
  hydrated: false,

  user: null,
  quota: DEFAULT_QUOTA,
  isAuthenticated: false,
  authChecked: false,

  updateQuota: (nextQuota) =>
    set((state) => {
      const merged = normalizeQuota(nextQuota, state.quota);
      return {
        quota: merged,
        user: state.user ? { ...state.user, quota: merged } : state.user,
      };
    }),

  authView: "login",
  direction: 0,

  loginForm: { ...defaultLoginForm },
  signupForm: { ...defaultSignupForm },
  signupStep: "register",
  verificationCode: [...defaultOtp],

  loginShowPass: false,
  signupShowPass: false,

  loading: false,
  error: "",

  clearError: () => set({ error: "" }),

  switchView: (view) =>
    set({
      direction: view === "signup" ? 1 : -1,
      authView: view,
      signupStep: "register",
      verificationCode: [...defaultOtp],
      loginShowPass: false,
      signupShowPass: false,
      error: "",
    }),

  setLoginField: (field, value) =>
    set((state) => ({
      loginForm: {
        ...state.loginForm,
        [field]: value,
      },
    })),

  setSignupField: (field, value) =>
    set((state) => ({
      signupForm: {
        ...state.signupForm,
        [field]: value,
      },
    })),

  setVerificationDigit: (index, value) =>
    set((state) => {
      const next = [...state.verificationCode];
      next[index] = value;
      return { verificationCode: next };
    }),

  toggleLoginPass: () => set((state) => ({ loginShowPass: !state.loginShowPass })),
  toggleSignupPass: () =>
    set((state) => ({ signupShowPass: !state.signupShowPass })),

  setSignupStep: (step) => set({ signupStep: step, error: "" }),

  requestVerificationCode: async () => {
    const { signupForm } = get();
    set({ loading: true, error: "" });
    try {
      await verifyEmailOtp(signupForm.email);
      set({ signupStep: "verify", loading: false, error: "" });
      return true;
    } catch (err) {
      set({ loading: false, error: err.message || "Failed to send code" });
      return false;
    }
  },

  verifyAndRegister: async () => {
    const { signupForm, verificationCode } = get();
    set({ loading: true, error: "" });
    try {
      const code = verificationCode.join("");

      await registerUser({
        email: signupForm.email,
        password: signupForm.password,
        full_name: signupForm.alias,
        code,
      });

      const loginPayload = await loginUser({
        email: signupForm.email,
        password: signupForm.password,
      });

      const token = loginPayload?.token || loginPayload?.accessToken || loginPayload?.data?.token;
      if (token && typeof window !== "undefined") {
        localStorage.setItem("token", token);
      }

      const loginUserObj = loginPayload?.user || null;
      const quota = normalizeQuota(loginUserObj?.quota, get().quota);
      const user = loginUserObj ? { ...loginUserObj, quota } : null;

      set({
        user,
        quota,
        isAuthenticated: true,
        authChecked: true,
        loading: false,
        error: "",
      });

      setSessionMarker();

      return true;
    } catch (err) {
      set({ loading: false, error: err.message || "Verification failed" });
      return false;
    }
  },

  login: async () => {
    const { loginForm } = get();
    set({ loading: true, error: "" });
    try {
      const payload = await loginUser({
        email: loginForm.email,
        password: loginForm.password,
      });

      const token = payload?.token || payload?.accessToken || payload?.data?.token;
      if (token && typeof window !== "undefined") {
        localStorage.setItem("token", token);
      }

      const rawUser = payload?.user || null;
      const quota = normalizeQuota(rawUser?.quota, get().quota);
      const user = rawUser ? { ...rawUser, quota } : null;

      set({
        user,
        quota,
        isAuthenticated: true,
        authChecked: true,
        loading: false,
        error: "",
      });

      setSessionMarker();

      return true;
    } catch (err) {
      set({ loading: false, error: err.message || "Login failed" });
      return false;
    }
  },

  fetchMe: async () => {
    set({ loading: true, error: "" });
    try {
      const rawUser = await getCurrentUser();
      const quota = normalizeQuota(rawUser?.quota, get().quota);
      const user = rawUser ? { ...rawUser, quota } : null;

      set({
        user,
        quota,
        isAuthenticated: true,
        authChecked: true,
        hydrated: true,
        loading: false,
      });
      setSessionMarker();
      return user;
    } catch {
      set({
        user: null,
        quota: DEFAULT_QUOTA,
        isAuthenticated: false,
        authChecked: true,
        hydrated: true,
        loading: false,
      });
      clearSessionMarker();
      return null;
    }
  },

  hydrateSession: async () => {
    if (get().hydrated && get().authChecked) return get().user;
    if (get().hydrated) return get().user;
    return get().fetchMe();
  },

  resetAuthFlow: () =>
    set({
      loginForm: { ...defaultLoginForm },
      signupForm: { ...defaultSignupForm },
      verificationCode: [...defaultOtp],
      signupStep: "register",
      loginShowPass: false,
      signupShowPass: false,
      loading: false,
      error: "",
    }),

  logout: async () => {
    set({ loading: true, error: "" });
    try {
      await logoutUser();
    } catch {
      // Even if backend logout fails, force local auth reset.
    }

    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("jwt");
      localStorage.removeItem("authToken");
    }

    set({
      user: null,
      quota: DEFAULT_QUOTA,
      isAuthenticated: false,
      authChecked: true,
      hydrated: true,
      loginForm: { ...defaultLoginForm },
      signupForm: { ...defaultSignupForm },
      verificationCode: [...defaultOtp],
      signupStep: "register",
      loginShowPass: false,
      signupShowPass: false,
      loading: false,
      error: "",
    });
    clearSessionMarker();
  },
}));