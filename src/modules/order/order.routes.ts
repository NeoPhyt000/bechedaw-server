import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as order from "./order.controller.js";

const router = Router();

// Sellers can buy from other sellers, so they are buyers too.
router.get("/mine/:id", verifyToken, requireRole("user", "seller"), order.getMyOrder);

export default router;
