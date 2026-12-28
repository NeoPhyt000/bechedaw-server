import { Router } from "express";
import { requireApprovedSeller, requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as order from "./order.controller.js";
import { refundRequestSchema, saleStatusSchema } from "./order.validation.js";

const router = Router();

// Sellers can buy from other sellers, so they are buyers too.
const buyerOnly = [verifyToken, requireRole("user", "seller")];
const sellerOnly = [verifyToken, requireApprovedSeller];
const adminOnly = [verifyToken, requireRole("admin")];

// Orders this person bought
router.get("/mine", buyerOnly, order.getMyOrders);
router.get("/mine/:id", buyerOnly, order.getMyOrder);
router.get("/mine/:id/together", buyerOnly, order.getOrdersPaidTogether);
router.patch("/mine/:id/delivered", buyerOnly, order.markReceived);
router.patch("/mine/:id/cancel", buyerOnly, order.cancelOrder);
router.patch("/mine/:id/refund-request", buyerOnly, validateBody(refundRequestSchema), order.requestRefund);

// Orders for this seller's own listings
router.get("/sales", sellerOnly, order.getMySales);
router.patch("/sales/:id/status", sellerOnly, validateBody(saleStatusSchema), order.updateSaleStatus);

// Admin. The refund itself is in payment.routes.ts.
router.get("/admin", adminOnly, order.getAllOrders);
router.get("/admin/:id", adminOnly, order.getAnyOrder);
router.patch("/admin/:id/decline-refund", adminOnly, order.declineRefund);

export default router;
