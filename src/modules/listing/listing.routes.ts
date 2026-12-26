import { Router } from "express";
import { requireApprovedSeller, requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as listing from "./listing.controller.js";
import {
  createListingSchema,
  featureListingSchema,
  reviewListingSchema,
  updateListingSchema,
} from "./listing.validation.js";

const router = Router();

const adminOnly = [verifyToken, requireRole("admin")];
const sellerOnly = [verifyToken, requireApprovedSeller];

// Admin
router.get("/admin", adminOnly, listing.getAllListings);
router.patch("/admin/:id/status", adminOnly, validateBody(reviewListingSchema), listing.reviewListing);
router.patch("/admin/:id/featured", adminOnly, validateBody(featureListingSchema), listing.featureListing);
router.delete("/admin/:id", adminOnly, listing.deleteAnyListing);

// Approved seller, only for their own listings
router.get("/mine", sellerOnly, listing.getMyListings);
router.get("/mine/:id", sellerOnly, listing.getMyListing);
router.post("/", sellerOnly, validateBody(createListingSchema), listing.createListing);
router.patch("/:id", sellerOnly, validateBody(updateListingSchema), listing.updateListing);
router.delete("/:id", sellerOnly, listing.deleteMyListing);

// Public. "/:id" stays last, or it would also match "/featured" and "/mine".
router.get("/", listing.getListings);
router.get("/featured", listing.getFeaturedListings);
router.get("/:id", listing.getListing);
router.post("/:id/view", listing.addView);

export default router;
