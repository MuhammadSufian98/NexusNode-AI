import { Router } from "express";
import { requireAuth } from "../auth/auth.controller.js";
import { getDocumentTree } from "./document.controller.js";

const router = Router();

router.get("/:id/tree", requireAuth, getDocumentTree);

export default router;
