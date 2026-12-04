import express from "express";
import { requireAuth } from "../auth/auth.controller.js";
import { createRateLimiter } from "../middleware/rateLimit.middleware.js";
import {
  buildSingleDocumentTree,
  buildGlobalMasterTree,
  getGeneratedTreeIds,
} from "../controllers/tree.controller.js";

const router = express.Router();

const treeBuildLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: "Too many knowledge tree generation requests. Please wait a moment.",
});

router.get("/ids", requireAuth, getGeneratedTreeIds);
router.post("/global", requireAuth, treeBuildLimiter, buildGlobalMasterTree);
router.post("/:documentId", requireAuth, treeBuildLimiter, buildSingleDocumentTree);

export default router;
