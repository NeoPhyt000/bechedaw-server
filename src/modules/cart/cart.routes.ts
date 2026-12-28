import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as cart from "./cart.controller.js";

const router = Router();

// Sellers can buy from other sellers, so they have a cart too.
const buyerOnly = [verifyToken, requireRole("user", "seller")];

router.get("/", buyerOnly, cart.getCart);
router.put("/:listingId", buyerOnly, cart.addListing);
router.delete("/:listingId", buyerOnly, cart.removeListing);

export default router;
