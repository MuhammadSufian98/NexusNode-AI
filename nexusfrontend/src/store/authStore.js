"use client";

import { create } from "zustand";
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  verifyEmailOtp,
} from "@/services/authApi";
import { updatePersonalization } from "@/services/profileApi";

const defaultLoginForm = {
  identifier: "",
  email: "",
  password: "",
};

const defaultSignupForm = {
  alias: "",
  username: "",
  email: "",
  password: "",
};

const defaultPersonalization = {
  role: "",
  customRole: "",
  field: "",
  customField: "",
  qualification: "",
  isComplete: false,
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
  serverOffline: false,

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
  personalizationForm: { ...defaultPersonalization },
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

  setPersonalizationField: (field, value) =>
    set((state) => ({
      personalizationForm: {
        ...state.personalizationForm,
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

  verifyAndRegister: async (personalizationOverride = null) => {
    const { signupForm, verificationCode, personalizationForm } = get();
    set({ loading: true, error: "" });
    try {
      const code = verificationCode.join("");
      const cleanUsername = String(signupForm.username || "")
        .trim()
        .toLowerCase()
        .replace(/^@+/, "");

      const pSource = personalizationOverride || personalizationForm;
      const resolvedRole =
        pSource.role === "Other"
          ? String(pSource.customRole || "Other").trim()
          : pSource.role;
      const resolvedField =
        pSource.field === "Other"
          ? String(pSource.customField || "Other").trim()
          : pSource.field;

      const personalizationPayload = {
        role: resolvedRole || "",
        field: resolvedField || "",
        qualification: pSource.qualification || "",
        isComplete: Boolean(pSource.isComplete),
      };

      await registerUser({
        email: signupForm.email,
        password: signupForm.password,
        full_name: signupForm.alias,
        username: cleanUsername || undefined,
        code,
        personalization: personalizationPayload,
      });

      const loginPayload = await loginUser({
        identifier: signupForm.email,
        password: signupForm.password,
      });

      const token = loginPayload?.token || loginPayload?.accessToken || loginPayload?.data?.token;
      if (token && typeof window !== "undefined") {
        localStorage.setItem("token", token);
      }

      const loginUserObj = loginPayload?.user || null;
      const quota = normalizeQuota(loginUserObj?.quota, get().quota);
      const user = loginUserObj
        ? {
            ...loginUserObj,
            personalization:
              loginUserObj.personalization || personalizationPayload,
            quota,
          }
        : null;

      set({
        user,
        quota,
        isAuthenticated: true,
        authChecked: true,
        hydrated: true,
        serverOffline: false,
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

  savePersonalization: async (personalizationData) => {
    const resolvedRole =
      personalizationData.role === "Other"
        ? String(personalizationData.customRole || "Other").trim()
        : personalizationData.role;
    const resolvedField =
      personalizationData.field === "Other"
        ? String(personalizationData.customField || "Other").trim()
        : personalizationData.field;

    const payload = {
      role: resolvedRole || "",
      field: resolvedField || "",
      qualification: personalizationData.qualification || "",
      isComplete: Boolean(
        resolvedRole && resolvedField && personalizationData.qualification
      ),
    };

    const res = await updatePersonalization(payload);
    const updatedPersonalization = res?.personalization || payload;

    set((state) => ({
      personalizationForm: { ...defaultPersonalization, ...updatedPersonalization },
      user: state.user
        ? { ...state.user, personalization: updatedPersonalization }
        : state.user,
    }));

    return updatedPersonalization;
  },

  login: async () => {
    const { loginForm } = get();
    set({ loading: true, error: "" });
    try {
      const identifier = String(
        loginForm.identifier || loginForm.email || ""
      ).trim();
      const payload = await loginUser({
        identifier,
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
        hydrated: true,
        serverOffline: false,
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
        serverOffline: false,
        loading: false,
      });
      setSessionMarker();
      return user;
    } catch (err) {
      const isNetworkOffline =
        !err?.response &&
        (err?.code === "ERR_NETWORK" ||
          err?.code === "ECONNABORTED" ||
          err?.message === "Network Error" ||
          /network|failed to fetch|connection refused|timeout/i.test(err?.message || ""));

      if (isNetworkOffline) {
        set({
          authChecked: true,
          hydrated: true,
          serverOffline: true,
          loading: false,
        });
        return null;
      }

      set({
        user: null,
        quota: DEFAULT_QUOTA,
        isAuthenticated: false,
        authChecked: true,
        hydrated: true,
        serverOffline: false,
        loading: false,
      });
      clearSessionMarker();
      return null;
    }
  },

  hydrateSession: async () => {
    if (get().hydrated && get().authChecked && !get().serverOffline) return get().user;
    if (get().hydrated && !get().serverOffline) return get().user;
    return get().fetchMe();
  },

  resetAuthFlow: () =>
    set({
      loginForm: { ...defaultLoginForm },
      signupForm: { ...defaultSignupForm },
      personalizationForm: { ...defaultPersonalization },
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

    // Stop active document polling and purge cached PDF binaries/blob URLs
    import("@/store/useDocumentStore")
      .then(({ useDocumentStore }) => useDocumentStore.getState().stopPolling())
      .catch(() => {});
    import("@/lib/pdfBlobCache")
      .then(({ clearPdfBlobCache }) => clearPdfBlobCache())
      .catch(() => {});

    set({
      user: null,
      quota: DEFAULT_QUOTA,
      isAuthenticated: false,
      authChecked: true,
      hydrated: true,
      loginForm: { ...defaultLoginForm },
      signupForm: { ...defaultSignupForm },
      personalizationForm: { ...defaultPersonalization },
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