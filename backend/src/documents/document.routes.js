import { Router } from "express";
import { requireAuth } from "../auth/auth.controller.js";
import {
  getDocumentTree,
  getCompanionBrief,
  generateStudioController,
  getStudioHistoryController,
  deleteStudioHistoryController,
} from "./document.controller.js";

const router = Router();

router.get("/studio/history", requireAuth, getStudioHistoryController);
router.delete("/studio/history/:id", requireAuth, deleteStudioHistoryController);
router.post("/studio/generate", requireAuth, generateStudioController);
router.post("/study-studio", requireAuth, generateStudioController);
router.get("/:id/tree", requireAuth, getDocumentTree);
router.get("/:id/companion-brief", requireAuth, getCompanionBrief);

export default router;
