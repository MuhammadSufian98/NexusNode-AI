import { Router } from "express";
import { requireAuth } from "../auth/auth.controller.js";
import { auditDocumentClaims, getDocumentTree } from "./document.controller.js";

const router = Router();

router.get("/:id/tree", requireAuth, getDocumentTree);
router.post("/audit-claims", requireAuth, auditDocumentClaims);

export default router;
