import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as wishlist from "./wishlist.controller.js";

const router = Router();

// Sellers can buy from other sellers, so they have a wishlist too.
const buyerOnly = [verifyToken, requireRole("user", "seller")];

router.get("/", buyerOnly, wishlist.getWishlist);
router.put("/:listingId", buyerOnly, wishlist.addListing);
router.delete("/:listingId", buyerOnly, wishlist.removeListing);

export default router;
