import {
  getRequest,
  patchRequest,
  postRequest,
  putRequest,
  uploadRequest,
  deleteRequest,
} from "@/lib/httpClient";

/**
 * Fetch authenticated user profile and live workspace metrics
 */
export async function getProfile() {
  return getRequest("/api/profile/me");
}

/**
 * Update user identity, role, organization, and RAG preferences
 */
export async function updateProfile(data) {
  return patchRequest("/api/profile", data);
}

/**
 * Upload a new avatar image (PNG, JPG, WEBP, max 2MB)
 */
export async function uploadAvatar(file) {
  const formData = new FormData();
  formData.append("avatar", file);
  return uploadRequest("/api/profile/avatar", formData);
}

/**
 * Remove current avatar image
 */
export async function deleteAvatar() {
  return deleteRequest("/api/profile/avatar");
}

/**
 * Change account password with current and new password verification
 */
export async function changePassword({ currentPassword, newPassword }) {
  return postRequest("/api/profile/change-password", {
    currentPassword,
    newPassword,
  });
}

/**
 * Save or update user RAG personalization (role, field, qualification)
 */
export async function updatePersonalization(personalization) {
  return putRequest("/api/profile/personalization", personalization);
}

export const profileApi = {
  getProfile,
  updateProfile,
  uploadAvatar,
  deleteAvatar,
  changePassword,
  updatePersonalization,
};

export default profileApi;
