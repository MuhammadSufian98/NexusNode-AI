import express from "express";
import multer from "multer";

import { requireAuth } from "../auth/auth.controller.js";
import {
  getProfile,
  updateProfile,
  updatePersonalization,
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

const uploadSingleAvatar = (req, res, next) => {
  upload.single("avatar")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          message: "Avatar file size limit exceeded. Maximum size allowed is 2MB.",
        });
      }
      if (err.message && err.message.startsWith("MIME_TYPE_VALIDATION_FAILED")) {
        return res.status(400).json({ message: err.message.split(": ")[1] });
      }
      return res.status(400).json({ message: err.message || "Avatar upload failed." });
    }
    return next();
  });
};

router.get("/me", requireAuth, getProfile);
router.patch("/", requireAuth, updateProfile);
router.put("/", requireAuth, updateProfile);
router.put("/personalization", requireAuth, updatePersonalization);
router.post("/avatar", requireAuth, uploadSingleAvatar, uploadAvatar);
router.delete("/avatar", requireAuth, deleteAvatar);
router.post("/change-password", requireAuth, changePassword);

export default router;
