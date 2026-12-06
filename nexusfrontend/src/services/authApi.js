import {
  getRequest,
  postRequest,
  patchRequest,
  deleteRequest,
  uploadRequest,
} from "@/lib/httpClient";

export async function checkUsernameAvailability(username) {
  return getRequest("/api/auth/check-username", { username });
}

export async function verifyEmailOtp(email) {
  return postRequest("/api/auth/verify-email", { email });
}

export async function verifySignupOtp({ email, code }) {
  return postRequest("/api/auth/verify-signup-otp", { email, code });
}

export async function registerUser({
  email,
  password,
  full_name,
  username,
  code,
  personalization,
}) {
  return postRequest("/api/auth/register", {
    email,
    password,
    full_name,
    ...(username ? { username } : {}),
    code,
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
