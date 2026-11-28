import express from "express";
import multer from "multer";

import { requireAuth } from "../auth/auth.controller.js";
import {
  getProfile,
  updateProfile,
  uploadAvatar,
  deleteAvatar,
  changePassword,
} from "./profile.controller.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024, // 2MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      return cb(
        new Error(
          "MIME_TYPE_VALIDATION_FAILED: Only PNG, JPEG, JPG, and WEBP image files are allowed.",
        ),
      );
    }
    cb(null, true);
  },
});

router.get("/me", requireAuth, getProfile);
router.patch("/", requireAuth, updateProfile);
router.put("/", requireAuth, updateProfile);
router.post("/avatar", requireAuth, upload.single("avatar"), uploadAvatar);
router.delete("/avatar", requireAuth, deleteAvatar);
router.post("/change-password", requireAuth, changePassword);

export default router;
