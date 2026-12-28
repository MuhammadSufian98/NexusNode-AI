"use client";

import { create } from "zustand";
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  parseSignupError,
  registerUser,
  verifyEmailOtp,
  updateTutorialPreference,
} from "@/services/authApi";
import { updatePersonalization } from "@/services/profileApi";
import {
  clearPersistedAuthStorage,
  resetAuthRedirectGuard,
} from "@/lib/httpClient";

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
  clearPersistedAuthStorage();
};

const purgeClientWorkspaceCaches = () => {
  import("@/store/useDocumentStore")
    .then(({ useDocumentStore }) => {
      useDocumentStore.getState().stopPolling();
      useDocumentStore.setState({
        documents: [],
        documentGroups: [],
        activeGroupId: null,
        selectedDocument: null,
        selectedDocumentIds: [],
        isLoading: false,
        isLoadingGroups: false,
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
  import("@/lib/pdfBlobCache")
    .then(({ clearPdfBlobCache }) => clearPdfBlobCache())
    .catch(() => {});
};

const isAuthUserNotFoundError = (err) => {
  const data = err?.response?.data;
  const code = String(data?.code || data?.errorCode || "").toLowerCase();
  const message = String(data?.message || data?.error || "").toLowerCase();
  return (
    code === "auth_user_not_found" ||
    code.includes("user_not_found") ||
    message.includes("auth_user_not_found") ||
    message.includes("user not found")
  );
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
  authStatus: "loading", // "loading" | "authenticated" | "unauthenticated"
  authFailureReason: null,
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
  signupOtpVerified: false,
  verificationCode: [...defaultOtp],

  loginShowPass: false,
  signupShowPass: false,

  loading: false,
  error: "",
  signupError: null,

  clearError: () => set({ error: "", signupError: null }),

  setSignupOtpVerified: (verified) =>
    set({ signupOtpVerified: Boolean(verified) }),

  switchView: (view) => {
    const nextView = view === "signup" ? "signup" : "login";
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/auth")) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete("view");
        if (nextView === "signup") {
          url.searchParams.set("mode", "signup");
        } else {
          url.searchParams.delete("mode");
        }
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (nextUrl !== currentUrl) {
          window.history.replaceState(window.history.state, "", nextUrl);
        }
      } catch {
        // ignore URL sync errors
      }
    }
    set({
      direction: nextView === "signup" ? 1 : -1,
      authView: nextView,
      signupStep: "register",
      signupOtpVerified: false,
      verificationCode: [...defaultOtp],
      loginShowPass: false,
      signupShowPass: false,
      error: "",
      signupError: null,
    });
  },

  setLoginField: (field, value) =>
    set((state) => ({
      loginForm: {
        ...state.loginForm,
        [field]: value,
      },
    })),

  setSignupField: (field, value) =>
    set((state) => {
      const nextSignupForm = {
        ...state.signupForm,
        [field]: value,
      };
      // If email changes, invalidate any prior OTP verification so stale codes can't be submitted.
      if (
        field === "email" &&
        String(value ?? "").trim().toLowerCase() !==
          String(state.signupForm.email ?? "").trim().toLowerCase()
      ) {
        return {
          signupForm: nextSignupForm,
          signupOtpVerified: false,
          verificationCode: [...defaultOtp],
          error: "",
          signupError: null,
        };
      }
      return {
        signupForm: nextSignupForm,
      };
    }),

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

  setSignupStep: (step) => set({ signupStep: step, error: "", signupError: null }),

  requestVerificationCode: async () => {
    const { signupForm } = get();
    const cleanEmail = String(signupForm.email || "").trim().toLowerCase();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      const parsed = {
        status: 400,
        code: "INVALID_EMAIL",
        message: "Please enter a valid email address.",
        fieldErrors: { email: "Please enter a valid email address." },
        retryable: false,
        isValidation: true,
      };
      set({ loading: false, error: parsed.message, signupError: parsed });
      return false;
    }

    set({ loading: true, error: "", signupError: null });
    try {
      await verifyEmailOtp(cleanEmail);
      set((state) => ({
        signupForm: { ...state.signupForm, email: cleanEmail },
        signupOtpVerified: false,
        verificationCode: [...defaultOtp],
        signupStep: "verify",
        loading: false,
        error: "",
        signupError: null,
      }));
      return true;
    } catch (err) {
      const parsed = parseSignupError(err, "Failed to send verification code. Please try again.");
      set({ loading: false, error: parsed.message, signupError: parsed });
      return false;
    }
  },

  verifyAndRegister: async (personalizationOverride = null) => {
    const {
      signupForm,
      verificationCode,
      personalizationForm,
      signupOtpVerified,
    } = get();

    const cleanEmail = String(signupForm.email || "").trim().toLowerCase();
    const cleanName = String(signupForm.alias || "").trim();
    const cleanUsername = String(signupForm.username || "")
      .trim()
      .toLowerCase()
      .replace(/^@+/, "");
    const password = typeof signupForm.password === "string" ? signupForm.password : "";
    const code = verificationCode.join("").trim();

    // Guard against missing/stale draft data before hitting /api/auth/register
    if (!cleanEmail || !cleanName || !cleanUsername || !password) {
      const parsed = {
        status: 400,
        code: "MISSING_FIELDS",
        message: "Please complete your account details before finishing signup.",
        fieldErrors: {},
        retryable: false,
        isValidation: true,
      };
      set({ loading: false, error: parsed.message, signupError: parsed });
      return false;
    }

    if (password.length < 8 || password.length > 128) {
      const parsed = {
        status: 400,
        code: "INVALID_PASSWORD",
        message: "Password must be between 8 and 128 characters.",
        fieldErrors: { password: "Password must be between 8 and 128 characters." },
        retryable: false,
        isValidation: true,
      };
      set({ loading: false, error: parsed.message, signupError: parsed });
      return false;
    }

    if (!signupOtpVerified || code.length !== 6) {
      const parsed = {
        status: 400,
        code: "OTP_REQUIRED",
        message: "Please verify your 6-digit email code before creating your account.",
        fieldErrors: { code: "Email verification code is missing or expired." },
        retryable: false,
        isValidation: true,
        isOtpError: true,
      };
      set({ loading: false, error: parsed.message, signupError: parsed });
      return false;
    }

    set({ loading: true, error: "", signupError: null });
    try {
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

      const registerPayload = await registerUser({
        email: cleanEmail,
        password,
        full_name: cleanName,
        username: cleanUsername,
        code,
        personalization: personalizationPayload,
      });

      // Use token & user directly from /api/auth/register (201) to avoid a redundant
      // login request that can fail after the TempCode has already been consumed.
      let authPayload = registerPayload;
      let token =
        authPayload?.token || authPayload?.accessToken || authPayload?.data?.token;
      let rawUserObj = authPayload?.user || authPayload?.data?.user;

      if (!token || !rawUserObj) {
        authPayload = await loginUser({
          identifier: cleanEmail,
          password,
        });
        token =
          authPayload?.token || authPayload?.accessToken || authPayload?.data?.token;
        rawUserObj = authPayload?.user || authPayload?.data?.user;
      }

      if (token && typeof window !== "undefined") {
        localStorage.setItem("token", token);
      }

      const registeredUserObj = sanitizeUser(rawUserObj);
      const quota = normalizeQuotaFromUser(registeredUserObj, get().quota);
      const user = registeredUserObj
        ? applyLocalTutorialOverride({
            ...registeredUserObj,
            personalization:
              registeredUserObj.personalization || personalizationPayload,
            quota,
          })
        : null;

      resetAuthRedirectGuard();
      set({
        user,
        quota,
        isAuthenticated: true,
        authChecked: true,
        authStatus: "authenticated",
        authFailureReason: null,
        hydrated: true,
        serverOffline: false,
        signupOtpVerified: true,
        loading: false,
        error: "",
        signupError: null,
      });

      setSessionMarker();

      return true;
    } catch (err) {
      const parsed = parseSignupError(err, "Registration failed. Please try again.");
      set({
        loading: false,
        error: parsed.message,
        signupError: parsed,
        ...(parsed.isOtpError ? { signupOtpVerified: false } : {}),
      });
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

      resetAuthRedirectGuard();
      set({
        user,
        quota,
        isAuthenticated: true,
        authChecked: true,
        authStatus: "authenticated",
        authFailureReason: null,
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
      set({
        loading: true,
        error: "",
        authStatus: get().isAuthenticated ? "authenticated" : "loading",
      });
      try {
        const mePayload = await getCurrentUser();
        const extractedUser =
          mePayload?.user || mePayload?.data?.user || mePayload?.data || mePayload;
        const rawUser = sanitizeUser(extractedUser);
        const quota = normalizeQuotaFromUser(rawUser, get().quota);
        const user = rawUser ? applyLocalTutorialOverride({ ...rawUser, quota }) : null;

        if (!user) {
          clearSessionMarker();
          purgeClientWorkspaceCaches();
          set({
            user: null,
            quota: DEFAULT_QUOTA,
            isAuthenticated: false,
            authChecked: true,
            authStatus: "unauthenticated",
            authFailureReason: "session_expired",
            hydrated: true,
            serverOffline: false,
            loading: false,
          });
          return null;
        }

        resetAuthRedirectGuard();
        set({
          user,
          quota,
          isAuthenticated: true,
          authChecked: true,
          authStatus: "authenticated",
          authFailureReason: null,
          hydrated: true,
          serverOffline: false,
          loading: false,
        });
        setSessionMarker();
        return user;
      } catch (err) {
        const status = err?.response?.status;
        const isNetworkOffline =
          !err?.response &&
          (err?.code === "ERR_NETWORK" ||
            err?.code === "ECONNABORTED" ||
            err?.message === "Network Error" ||
            /network|failed to fetch|connection refused|timeout/i.test(err?.message || ""));

        if (isNetworkOffline) {
          set({
            authChecked: true,
            authStatus: get().isAuthenticated ? "authenticated" : "unauthenticated",
            hydrated: true,
            serverOffline: true,
            loading: false,
          });
          return null;
        }

        const failureReason =
          status === 401 && isAuthUserNotFoundError(err)
            ? "auth_user_not_found"
            : "session_expired";

        clearSessionMarker();
        purgeClientWorkspaceCaches();
        set({
          user: null,
          quota: DEFAULT_QUOTA,
          isAuthenticated: false,
          authChecked: true,
          authStatus: "unauthenticated",
          authFailureReason: failureReason,
          hydrated: true,
          serverOffline: false,
          loading: false,
        });
        return null;
      } finally {
        inFlightFetchMe = null;
        if (get().loading) {
          set({ loading: false });
        }
      }
    })();

    return inFlightFetchMe;
  },

  hydrateSession: async () => {
    if (inFlightFetchMe) return inFlightFetchMe;
    const state = get();
    if (state.authStatus === "unauthenticated" && state.authChecked && !state.serverOffline) {
      return null;
    }
    if (state.hydrated && state.authChecked && !state.serverOffline) return state.user;
    if (state.hydrated && !state.serverOffline) return state.user;
    return state.fetchMe();
  },

  resetAuthFlow: () =>
    set({
      loginForm: { ...defaultLoginForm },
      signupForm: { ...defaultSignupForm },
      personalizationForm: { ...defaultPersonalization },
      verificationCode: [...defaultOtp],
      signupStep: "register",
      signupOtpVerified: false,
      loginShowPass: false,
      signupShowPass: false,
      loading: false,
      error: "",
      signupError: null,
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
      authStatus: "unauthenticated",
      authFailureReason: null,
      hydrated: true,
      loginForm: { ...defaultLoginForm },
      signupForm: { ...defaultSignupForm },
      personalizationForm: { ...defaultPersonalization },
      verificationCode: [...defaultOtp],
      signupStep: "register",
      signupOtpVerified: false,
      loginShowPass: false,
      signupShowPass: false,
      loading: false,
      error: "",
      signupError: null,
    });

    // Stop active document polling and purge cached documents, chats, & PDF binaries
    import("@/store/useDocumentStore")
      .then(({ useDocumentStore }) => {
        useDocumentStore.getState().stopPolling();
        useDocumentStore.setState({
          documents: [],
          documentGroups: [],
          activeGroupId: null,
          selectedDocument: null,
          selectedDocumentIds: [],
          isLoading: false,
          isLoadingGroups: false,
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