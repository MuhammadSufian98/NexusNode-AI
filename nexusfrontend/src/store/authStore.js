"use client";

import { create } from "zustand";
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  verifyEmailOtp,
  updateTutorialPreference,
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
  document.cookie = `token=; Path=/; Max-Age=0; SameSite=Lax${secureAttr}`;
  document.cookie = `jwt=; Path=/; Max-Age=0; SameSite=Lax${secureAttr}`;
  document.cookie = `auth_token=; Path=/; Max-Age=0; SameSite=Lax${secureAttr}`;
};

export const DEFAULT_QUOTA = {
  plan: "",
  planTier: "free",
  resetDate: "Daily",
  tokens: {
    used: 0,
    limit: 0,
    percent: 0,
  },
  storage: {
    usedMB: 0,
    limitMB: 0,
    percent: 0,
  },
  documents: {
    used: 0,
    limit: 0,
    percent: 0,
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
  const numericTokensUsed = Number(tokensUsed) || 0;
  const numericTokensLimit = Number(tokensLimit) || 0;
  const tokensPercent =
    numericTokensLimit > 0
      ? Math.min(100, Math.round((numericTokensUsed / numericTokensLimit) * 100))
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
  const numericStorageUsed = Number(Number(storageUsedMB).toFixed(1)) || 0;
  const numericStorageLimit = Number(Number(storageLimitMB).toFixed(1)) || 0;
  const storagePercent =
    numericStorageLimit > 0
      ? Math.min(100, Math.round((numericStorageUsed / numericStorageLimit) * 100))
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
  const numericDocsUsed = Number(docsUsed) || 0;
  const numericDocsLimit = Number(docsLimit) || 0;
  const docsPercent =
    numericDocsLimit > 0
      ? Math.min(100, Math.round((numericDocsUsed / numericDocsLimit) * 100))
      : 0;

  const planTier =
    rawQuota.planTier ||
    rawQuota.tier ||
    rawQuota.plan_tier ||
    prevQuota.planTier ||
    "free";

  return {
    plan: rawQuota.plan || planTier || prevQuota.plan,
    planTier,
    resetDate:
      rawQuota.resetDate ||
      rawQuota.resetsAt ||
      rawQuota.reset_date ||
      prevQuota.resetDate,
    tokens: {
      used: numericTokensUsed,
      limit: numericTokensLimit,
      percent: tokensPercent,
    },
    storage: {
      usedMB: numericStorageUsed,
      limitMB: numericStorageLimit,
      percent: storagePercent,
    },
    documents: {
      used: numericDocsUsed,
      limit: numericDocsLimit,
      percent: docsPercent,
    },
  };
}

export function normalizeQuotaFromUser(rawUser, prevQuota = DEFAULT_QUOTA) {
  if (!rawUser || typeof rawUser !== "object") return prevQuota;
  const baseQuota = normalizeQuota(rawUser.quota, prevQuota);
  const limits = rawUser.limits || {};
  const planTier = rawUser.planTier || baseQuota.planTier || "free";

  const tokensUsed =
    rawUser.tokensUsedToday ??
    rawUser.quota?.tokens?.used ??
    rawUser.quota?.tokensUsed ??
    baseQuota.tokens.used;
  const tokensLimit =
    limits.dailyTokenLimit ??
    rawUser.quota?.tokens?.limit ??
    rawUser.quota?.tokensLimit ??
    baseQuota.tokens.limit;
  const numericTokensUsed = Number(tokensUsed) || 0;
  const numericTokensLimit = Number(tokensLimit) || 0;
  const tokensPercent =
    planTier === "unlimited" || numericTokensLimit <= 0
      ? 0
      : Math.min(100, Math.round((numericTokensUsed / numericTokensLimit) * 100));

  const docsLimit =
    limits.maxDocuments ??
    rawUser.quota?.documents?.limit ??
    baseQuota.documents.limit;
  const numericDocsLimit = Number(docsLimit) || 0;
  const docsPercent =
    numericDocsLimit > 0
      ? Math.min(100, Math.round((baseQuota.documents.used / numericDocsLimit) * 100))
      : 0;

  return {
    ...baseQuota,
    plan: rawUser.quota?.plan || `${planTier.charAt(0).toUpperCase()}${planTier.slice(1)} Plan`,
    planTier,
    tokens: {
      used: numericTokensUsed,
      limit: numericTokensLimit,
      percent: tokensPercent,
    },
    documents: {
      used: baseQuota.documents.used,
      limit: numericDocsLimit,
      percent: docsPercent,
    },
  };
}

export function sanitizeUser(rawUser) {
  if (!rawUser || typeof rawUser !== "object") return null;
  const {
    pwd_hash: _pwdHash,
    passwordHash: _passwordHash,
    password: _password,
    __v: _v,
    ...safeUser
  } = rawUser;
  return safeUser;
}

const TUTORIAL_DISMISSED_PREFIX = "nn_tutorial_dismissed_v1_";

const getTutorialStorageKey = (user) => {
  const id = user?.id || user?._id || user?.email;
  return id ? `${TUTORIAL_DISMISSED_PREFIX}${String(id)}` : null;
};

const isTutorialDismissedLocally = (user) => {
  if (typeof window === "undefined") return false;
  try {
    const key = getTutorialStorageKey(user);
    return key ? localStorage.getItem(key) === "1" : false;
  } catch {
    return false;
  }
};

const setTutorialDismissedLocally = (user, dismissed) => {
  if (typeof window === "undefined") return;
  try {
    const key = getTutorialStorageKey(user);
    if (!key) return;
    if (dismissed) {
      localStorage.setItem(key, "1");
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
};

const applyLocalTutorialOverride = (user) => {
  if (!user || typeof user !== "object") return user;
  if (isTutorialDismissedLocally(user)) {
    return { ...user, showTutorial: false };
  }
  return user;
};

let inFlightFetchMe = null;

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

  updateByok: (nextByok) =>
    set((state) => {
      if (!nextByok || typeof nextByok !== "object" || !state.user) return state;
      const prevByok = state.user.byok || {};
      const tokensUsed = Number(nextByok.totalTokens ?? nextByok.tokensUsed ?? prevByok.tokensUsed ?? 0);
      const requestsCount = Number(nextByok.totalRequests ?? nextByok.requestsCount ?? prevByok.requestsCount ?? 0);
      const usage5h = Number(nextByok.tokens5h ?? nextByok.usage5h ?? prevByok.usage5h ?? tokensUsed);
      const usage24h = Number(nextByok.tokens24h ?? nextByok.usage24h ?? prevByok.usage24h ?? tokensUsed);
      const usage7d = Number(nextByok.tokens7d ?? nextByok.usage7d ?? prevByok.usage7d ?? tokensUsed);
      return {
        user: {
          ...state.user,
          byok: {
            ...prevByok,
            ...nextByok,
            requestsCount,
            totalRequests: requestsCount,
            tokensUsed,
            totalTokens: tokensUsed,
            usage5h,
            tokens5h: usage5h,
            usage24h,
            tokens24h: usage24h,
            usage7d,
            tokens7d: usage7d,
            rateLimit: nextByok.rateLimit !== undefined ? nextByok.rateLimit : prevByok.rateLimit ?? null,
          },
        },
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

      const loginUserObj = sanitizeUser(
        loginPayload?.user || loginPayload?.data?.user
      );
      const quota = normalizeQuotaFromUser(loginUserObj, get().quota);
      const user = loginUserObj
        ? applyLocalTutorialOverride({
            ...loginUserObj,
            personalization:
              loginUserObj.personalization || personalizationPayload,
            quota,
          })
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

      const rawUser = sanitizeUser(payload?.user || payload?.data?.user);
      const quota = normalizeQuotaFromUser(rawUser, get().quota);
      const user = rawUser ? applyLocalTutorialOverride({ ...rawUser, quota }) : null;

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
    if (inFlightFetchMe) return inFlightFetchMe;

    inFlightFetchMe = (async () => {
      set({ loading: true, error: "" });
      try {
        const mePayload = await getCurrentUser();
        const extractedUser =
          mePayload?.user || mePayload?.data?.user || mePayload?.data || mePayload;
        const rawUser = sanitizeUser(extractedUser);
        const quota = normalizeQuotaFromUser(rawUser, get().quota);
        const user = rawUser ? applyLocalTutorialOverride({ ...rawUser, quota }) : null;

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
      } finally {
        inFlightFetchMe = null;
      }
    })();

    return inFlightFetchMe;
  },

  hydrateSession: async () => {
    if (inFlightFetchMe) return inFlightFetchMe;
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
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("token");
        localStorage.removeItem("jwt");
        localStorage.removeItem("authToken");
        localStorage.removeItem("nexus_companion_prefs_v1");
      } catch {
        // ignore storage errors
      }
    }
    clearSessionMarker();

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

    // Stop active document polling and purge cached documents, chats, & PDF binaries
    import("@/store/useDocumentStore")
      .then(({ useDocumentStore }) => {
        useDocumentStore.getState().stopPolling();
        useDocumentStore.setState({
          documents: [],
          selectedDocument: null,
          selectedDocumentIds: [],
        });
      })
      .catch(() => {});
    import("@/store/useChatStore")
      .then(({ useChatStore }) => {
        useChatStore.setState({
          messages: [],
          activeChatId: null,
        });
      })
      .catch(() => {});
    import("@/store/useUiStore")
      .then(({ useUiStore }) => {
        useUiStore.getState().setActiveSection("overview");
      })
      .catch(() => {});
    import("@/lib/pdfBlobCache")
      .then(({ clearPdfBlobCache }) => clearPdfBlobCache())
      .catch(() => {});

    try {
      await Promise.race([
        logoutUser(),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ]);
    } catch {
      // Even if backend logout fails, local auth state & cookies are already cleared.
    }
  },

  setShowTutorial: async (showTutorial) => {
    const val = Boolean(showTutorial);
    const currentUser = get().user;
    if (currentUser) {
      setTutorialDismissedLocally(currentUser, !val);
    }
    set((state) => ({
      user: state.user ? { ...state.user, showTutorial: val } : state.user,
    }));
    try {
      await updateTutorialPreference(val);
    } catch {
      // Non-blocking if backend endpoint is unavailable or offline
    }
  },
}));