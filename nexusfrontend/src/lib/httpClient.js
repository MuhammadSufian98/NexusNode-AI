import axios from "axios";

// 1. Base URL configuration with fallback
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:5000"
).replace(/\/$/, "");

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
      // Exclude auth check/login/logout endpoints to avoid circular triggers
      if (
        !reqUrl.includes("/api/auth/login") &&
        !reqUrl.includes("/api/auth/logout") &&
        !reqUrl.includes("/api/auth/me")
      ) {
        try {
          // Clear session markers and trigger clean state logout
          localStorage.removeItem("token");
          localStorage.removeItem("jwt");
          localStorage.removeItem("authToken");
          document.cookie = "nn_session=; Path=/; Max-Age=0; SameSite=Lax";
        } catch {
          // ignore localStorage access issues in private modes
        }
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
