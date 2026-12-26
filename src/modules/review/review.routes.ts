import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as review from "./review.controller.js";
import { createReviewSchema } from "./review.validation.js";

const router = Router();

const adminOnly = [verifyToken, requireRole("admin")];
// Sellers can buy from other sellers, so they are buyers too.
const buyerOnly = [verifyToken, requireRole("user", "seller")];

// Public
router.get("/testimonials", review.getTestimonials);
router.get("/seller/:sellerId", review.getSellerReviews);

// Buyer
router.get("/mine", buyerOnly, review.getMyReviews);
router.post("/", buyerOnly, validateBody(createReviewSchema), review.createReview);

// Admin
router.get("/", adminOnly, review.getAllReviews);
router.delete("/:id", adminOnly, review.removeReview);

export default router;
