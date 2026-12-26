import { Router } from "express";
import { requireApprovedSeller, requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as order from "./order.controller.js";
import { saleStatusSchema } from "./order.validation.js";

const router = Router();

// Sellers can buy from other sellers, so they are buyers too.
const buyerOnly = [verifyToken, requireRole("user", "seller")];
const sellerOnly = [verifyToken, requireApprovedSeller];

// Orders this person bought
router.get("/mine", buyerOnly, order.getMyOrders);
router.get("/mine/:id", buyerOnly, order.getMyOrder);
router.patch("/mine/:id/delivered", buyerOnly, order.markReceived);
router.patch("/mine/:id/cancel", buyerOnly, order.cancelOrder);

// Orders for this seller's own listings
router.get("/sales", sellerOnly, order.getMySales);
router.patch("/sales/:id/status", sellerOnly, validateBody(saleStatusSchema), order.updateSaleStatus);

export default router;
