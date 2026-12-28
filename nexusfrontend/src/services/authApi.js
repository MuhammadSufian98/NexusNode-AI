import {
  getRequest,
  postRequest,
  patchRequest,
  deleteRequest,
  uploadRequest,
} from "@/lib/httpClient";

const normalizeSignupEmail = (value = "") =>
  String(value ?? "").trim().toLowerCase();

const normalizeSignupCode = (value = "") =>
  String(value ?? "").trim();

const normalizeSignupUsername = (value = "") =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");

/**
 * Unwraps structured backend error responses for signup calls
 * (verify-email, verify-signup-otp, register) into a consistent shape.
 */
export function parseSignupError(err, fallbackMessage = "Something went wrong. Please try again.") {
  const status = err?.response?.status ?? null;
  const data = err?.response?.data;
  const isObjectData = data && typeof data === "object";

  const code =
    (isObjectData && typeof data.code === "string" && data.code) ||
    (typeof err?.code === "string" && err.code) ||
    null;

  // Unwrap field-level validation errors if backend returns them as array or map
  let fieldErrors = {};
  if (isObjectData && data.errors) {
    if (Array.isArray(data.errors)) {
      data.errors.forEach((item) => {
        if (typeof item === "string") {
          fieldErrors._form = fieldErrors._form
            ? `${fieldErrors._form} ${item}`
            : item;
        } else if (item && typeof item === "object") {
          const key = item.field || item.path || item.param || "_form";
          const msg = item.message || item.msg || String(item);
          if (msg) fieldErrors[key] = msg;
        }
      });
    } else if (typeof data.errors === "object") {
      Object.entries(data.errors).forEach(([key, val]) => {
        if (Array.isArray(val)) {
          fieldErrors[key] = val.filter(Boolean).join(" ");
        } else if (val && typeof val === "object" && val.message) {
          fieldErrors[key] = String(val.message);
        } else if (val != null) {
          fieldErrors[key] = String(val);
        }
      });
    }
  }

  const rawBackendMessage =
    (isObjectData && typeof data.message === "string" && data.message.trim()) ||
    (isObjectData && typeof data.error === "string" && data.error.trim()) ||
    (isObjectData &&
      data.error &&
      typeof data.error === "object" &&
      typeof data.error.message === "string" &&
      data.error.message.trim()) ||
    (typeof data === "string" && data.trim() && data.length < 240 ? data.trim() : "") ||
    "";

  const isGenericAxiosMessage =
    typeof err?.message === "string" &&
    /^Request failed with status code \d+$/i.test(err.message.trim());

  const isNetworkError =
    !err?.response &&
    (code === "ERR_NETWORK" ||
      code === "ECONNABORTED" ||
      err?.message === "Network Error" ||
      /network|failed to fetch|connection refused|timeout/i.test(err?.message || ""));

  let message =
    rawBackendMessage ||
    (err?.userFriendlyMessage && !/^Request failed with status code \d+$/i.test(err.userFriendlyMessage)
      ? err.userFriendlyMessage
      : "") ||
    (!isGenericAxiosMessage && err?.message ? err.message : "") ||
    fallbackMessage;

  if (isNetworkError) {
    message = "Unable to reach the server. Please check your connection and try again.";
  }

  const lowerMsg = message.toLowerCase();
  const isConflict = status === 409;
  const isEmailConflict =
    isConflict && (lowerMsg.includes("email") || lowerMsg.includes("account"));
  const isUsernameConflict =
    isConflict && lowerMsg.includes("username");
  const isValidation = status === 400 || status === 422;
  const isOtpError =
    (isValidation || status === 429) &&
    (lowerMsg.includes("otp") ||
      lowerMsg.includes("verification code") ||
      lowerMsg.includes("expired") ||
      lowerMsg.includes("too many"));
  const isMailFailure =
    status === 503 &&
    (code === "EMAIL_DELIVERY_FAILED" ||
      lowerMsg.includes("verification code") ||
      lowerMsg.includes("email"));
  const isRateLimit = status === 429;
  const retryable = Boolean(isNetworkError || isMailFailure || status === 503 || status === 502 || status === 504);

  if (status === 409 && !rawBackendMessage) {
    message = "An account with this email already exists.";
  } else if (isMailFailure && !rawBackendMessage) {
    message = "Could not send verification email right now. Please try again in a moment.";
  } else if (status === 503 && !rawBackendMessage) {
    message = "Service is temporarily unavailable. Please try again shortly.";
  }

  return {
    status,
    code,
    message,
    fieldErrors,
    retryable,
    isNetworkError,
    isConflict,
    isEmailConflict,
    isUsernameConflict,
    isValidation,
    isOtpError,
    isMailFailure,
    isRateLimit,
  };
}

export async function checkUsernameAvailability(username) {
  return getRequest("/api/auth/check-username", {
    username: normalizeSignupUsername(username),
  });
}

export async function verifyEmailOtp(email) {
  return postRequest("/api/auth/verify-email", {
    email: normalizeSignupEmail(email),
  });
}

export async function verifySignupOtp({ email, code }) {
  return postRequest("/api/auth/verify-signup-otp", {
    email: normalizeSignupEmail(email),
    code: normalizeSignupCode(code),
  });
}

export async function registerUser({
  email,
  password,
  full_name,
  username,
  code,
  personalization,
}) {
  const cleanUsername = normalizeSignupUsername(username);
  return postRequest("/api/auth/register", {
    email: normalizeSignupEmail(email),
    password,
    full_name: String(full_name ?? "").trim(),
    ...(cleanUsername ? { username: cleanUsername } : {}),
    code: normalizeSignupCode(code),
    ...(personalization ? { personalization } : {}),
  });
}

export async function loginUser({ identifier, email, password }) {
  const idValue = String(identifier ?? email ?? "").trim();
  return postRequest("/api/auth/login", {
    identifier: idValue,
    email: idValue,
    password,
  });
}

export async function forgotPassword(email) {
  return postRequest("/api/auth/forgot-password", { email });
}

export async function verifyResetOtp({ email, code }) {
  return postRequest("/api/auth/verify-reset-otp", { email, code });
}

export async function resetPassword({ resetToken, newPassword, email }) {
  return postRequest("/api/auth/reset-password", {
    resetToken,
    newPassword,
    ...(email ? { email } : {}),
  });
}

export async function getCurrentUser() {
  return getRequest("/api/profile/me");
}

export async function logoutUser() {
  return postRequest("/api/auth/logout");
}

export async function updateUserProfile({ full_name, email }) {
  return patchRequest("/api/profile", { full_name, email });
}

export async function updateTutorialPreference(showTutorial) {
  return patchRequest("/api/auth/tutorial", { showTutorial: Boolean(showTutorial) });
}

export async function uploadUserAvatar(file) {
  const formData = new FormData();
  formData.append("avatar", file);
  return uploadRequest("/api/profile/avatar", formData);
}

export async function deleteUserAvatar() {
  return deleteRequest("/api/profile/avatar");
}

export const authApi = {
  parseSignupError,
  checkUsernameAvailability,
  verifyEmailOtp,
  verifySignupOtp,
  registerUser,
  loginUser,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  getCurrentUser,
  logoutUser,
  updateUserProfile,
  uploadUserAvatar,
  deleteUserAvatar,
};

export default authApi;
