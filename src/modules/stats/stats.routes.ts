import { Router } from "express";
import { requireApprovedSeller, requireRole } from "../../middleware/requireRole.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as stats from "./stats.controller.js";

const router = Router();

// The numbers on the first page of each dashboard.
router.get("/user", verifyToken, requireRole("user"), stats.getBuyerStats);
router.get("/seller", verifyToken, requireApprovedSeller, stats.getSellerStats);
router.get("/admin", verifyToken, requireRole("admin"), stats.getAdminStats);

export default router;
