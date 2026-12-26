import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as payment from "./payment.controller.js";
import { checkoutSchema } from "./payment.validation.js";

const router = Router();

// Sellers can buy from other sellers, so they are buyers too.
const buyerOnly = [verifyToken, requireRole("user", "seller")];
const adminOnly = [verifyToken, requireRole("admin")];

router.post("/checkout", buyerOnly, validateBody(checkoutSchema), payment.startCheckout);
router.post("/orders/:orderId/check", buyerOnly, payment.checkPayment);

router.get("/", adminOnly, payment.getAllPayments);
router.post("/orders/:orderId/refund", adminOnly, payment.refundOrder);

// No login needed: the result always comes from Stripe, not from the browser.
router.get("/callback", payment.paymentCallback);

export default router;
