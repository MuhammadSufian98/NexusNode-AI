import axios from "axios";

// 1. Base URL configuration (require env var in production, localhost fallback only in dev)
const isProduction = process.env.NODE_ENV === "production";
const rawApiUrl =
  process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_BASE_URL;
const API_URL = (rawApiUrl || (isProduction ? "" : "http://localhost:5000")).replace(
  /\/$/,
  ""
);

let isRedirectingToAuth = false;

/**
 * Reset the single-shot auth redirect guard after a fresh successful login/register.
 */
export function resetAuthRedirectGuard() {
  isRedirectingToAuth = false;
}

/**
 * Synchronously clear all client-accessible auth tokens and session cookies.
 */
export function clearPersistedAuthStorage() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("jwt");
    localStorage.removeItem("authToken");
    localStorage.removeItem("nn_doc_groups_v1");
  } catch {
    // ignore localStorage access issues in private modes
  }

  try {
    const cookieNames = ["nn_session", "token", "jwt", "auth_token"];
    for (const name of cookieNames) {
      document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
      document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax; Secure`;
    }
  } catch {
    // ignore cookie write errors
  }
}

function isUserNotFoundError(error) {
  const data = error?.response?.data;
  const code = String(data?.code || data?.errorCode || "").toLowerCase();
  const message = String(data?.message || data?.error || "").toLowerCase();
  return (
    code === "auth_user_not_found" ||
    code.includes("user_not_found") ||
    message.includes("auth_user_not_found") ||
    message.includes("user not found")
  );
}

/**
 * Clears local auth credentials, resets Zustand auth/RAG state, stops polling,
 * and performs a single-shot redirect to /auth/login when on a protected route.
 */
export function handleUnauthorizedSession({
  reason = "session_expired",
  redirectToSignup = false,
  forceRedirect = false,
} = {}) {
  if (typeof window === "undefined") return;

  clearPersistedAuthStorage();

  // Lazily reset Zustand stores to avoid circular module imports
  import("@/store/authStore")
    .then(({ useAuth }) => {
      useAuth.setState({
        user: null,
        isAuthenticated: false,
        authChecked: true,
        authStatus: "unauthenticated",
        authFailureReason: redirectToSignup ? "auth_user_not_found" : reason,
        hydrated: true,
        serverOffline: false,
        loading: false,
      });
    })
    .catch(() => {});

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

  const pathname = window.location.pathname || "";
  const isOnAuthRoute = pathname.startsWith("/auth");
  const isOnProtectedRoute = pathname.startsWith("/dashboard");

  if (!isOnAuthRoute && (isOnProtectedRoute || forceRedirect) && !isRedirectingToAuth) {
    isRedirectingToAuth = true;
    const params = new URLSearchParams();
    if (redirectToSignup) {
      params.set("mode", "signup");
    }
    params.set("reason", reason || "session_expired");
    window.location.replace(`/auth/login?${params.toString()}`);
  }
}

// 2. Base Axios instance with 60-second timeout for cold-start RAG endpoints
const httpClient = axios.create({
  baseURL: API_URL,
  timeout: 60000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// 3. Request Interceptor: Attach Authorization Bearer token from localStorage
httpClient.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const token =
        localStorage.getItem("token") ||
        localStorage.getItem("jwt") ||
        localStorage.getItem("authToken");

      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 4. Response Interceptor: Preserve error response and attach userFriendlyMessage
httpClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Global 401 Unauthorized handler
    if (error.response?.status === 401 && typeof window !== "undefined") {
      const reqUrl = error.config?.url || "";
      const isAuthMutation =
        reqUrl.includes("/api/auth/login") ||
        reqUrl.includes("/api/auth/logout") ||
        reqUrl.includes("/api/auth/register") ||
        reqUrl.includes("/api/auth/verify-email") ||
        reqUrl.includes("/api/auth/verify-signup-otp") ||
        reqUrl.includes("/api/auth/forgot-password") ||
        reqUrl.includes("/api/auth/verify-reset-otp") ||
        reqUrl.includes("/api/auth/reset-password");

      if (!isAuthMutation) {
        const userNotFound = isUserNotFoundError(error);
        error.__handledUnauthorized = true;
        handleUnauthorizedSession({
          reason: "session_expired",
          redirectToSignup: userNotFound,
        });
      }
    }

    const customMessage =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      "An unexpected network error occurred.";

    // Attach userFriendlyMessage directly to error object, preserving error.response
    error.userFriendlyMessage = customMessage;
    return Promise.reject(error);
  }
);

// Helper for extracting clean error messages from caught errors
export const extractErrorMessage = (error, defaultFallback = "An unexpected error occurred.") => {
  return (
    error.userFriendlyMessage ||
    error.response?.data?.message ||
    error.response?.data?.error ||
    error.message ||
    defaultFallback
  );
};

/**
 * Generic GET request wrapper
 * @param {string} url - Target URL/endpoint
 * @param {object} [params={}] - Query parameters
 * @param {object} [config={}] - Additional Axios request configuration
 * @returns {Promise<any>} Response data
 */
export async function getRequest(url, params = {}, config = {}) {
  try {
    const res = await httpClient.get(url, {
      ...config,
      params: { ...(config.params || {}), ...params },
    });
    return res.data;
  } catch (error) {
    if (!error.userFriendlyMessage) {
      error.userFriendlyMessage = extractErrorMessage(error, "Failed to fetch data.");
    }
    throw error;
  }
}

/**
 * Generic POST request wrapper
 * @param {string} url - Target URL/endpoint
 * @param {any} [data={}] - Request body payload
 * @param {object} [config={}] - Additional Axios request configuration
 * @returns {Promise<any>} Response data
 */
export async function postRequest(url, data = {}, config = {}) {
  try {
    const res = await httpClient.post(url, data, config);
    return res.data;
  } catch (error) {
    if (!error.userFriendlyMessage) {
      error.userFriendlyMessage = extractErrorMessage(error, "Failed to send request.");
    }
    throw error;
  }
}

/**
 * Generic PUT request wrapper
 * @param {string} url - Target URL/endpoint
 * @param {any} [data={}] - Request body payload
 * @param {object} [config={}] - Additional Axios request configuration
 * @returns {Promise<any>} Response data
 */
export async function putRequest(url, data = {}, config = {}) {
  try {
    const res = await httpClient.put(url, data, config);
    return res.data;
  } catch (error) {
    if (!error.userFriendlyMessage) {
      error.userFriendlyMessage = extractErrorMessage(error, "Failed to update resource.");
    }
    throw error;
  }
}

/**
 * Generic PATCH request wrapper
 * @param {string} url - Target URL/endpoint
 * @param {any} [data={}] - Request body payload
 * @param {object} [config={}] - Additional Axios request configuration
 * @returns {Promise<any>} Response data
 */
export async function patchRequest(url, data = {}, config = {}) {
  try {
    const res = await httpClient.patch(url, data, config);
    return res.data;
  } catch (error) {
    if (!error.userFriendlyMessage) {
      error.userFriendlyMessage = extractErrorMessage(error, "Failed to patch resource.");
    }
    throw error;
  }
}

/**
 * Generic DELETE request wrapper
 * @param {string} url - Target URL/endpoint
 * @param {object} [config={}] - Additional Axios request configuration
 * @returns {Promise<any>} Response data
 */
export async function deleteRequest(url, config = {}) {
  try {
    const res = await httpClient.delete(url, config);
    return res.data;
  } catch (error) {
    if (!error.userFriendlyMessage) {
      error.userFriendlyMessage = extractErrorMessage(error, "Failed to delete resource.");
    }
    throw error;
  }
}

/**
 * Generic Upload request wrapper (multipart/form-data)
 * @param {string} url - Target URL/endpoint
 * @param {FormData} formData - FormData object to upload
 * @param {object} [config={}] - Additional Axios request configuration
 * @returns {Promise<any>} Response data
 */
export async function uploadRequest(url, formData, config = {}) {
  try {
    const res = await httpClient.post(url, formData, {
      ...config,
      headers: {
        "Content-Type": "multipart/form-data",
        ...(config.headers || {}),
      },
    });
    return res.data;
  } catch (error) {
    if (!error.userFriendlyMessage) {
      error.userFriendlyMessage = extractErrorMessage(error, "Failed to upload data.");
    }
    throw error;
  }
}

export { httpClient };
export default httpClient;
