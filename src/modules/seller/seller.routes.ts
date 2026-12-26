import { Router } from "express";
import { checkImage, readImage } from "../../middleware/imageFile.js";
import { requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as seller from "./seller.controller.js";
import { applicationSchema, reviewSellerSchema } from "./seller.validation.js";

const router = Router();

const buyerOnly = [verifyToken, requireRole("user")];
const adminOnly = [verifyToken, requireRole("admin")];

// Buyer who wants to become a seller. The document photo is in a form field named "image".
router.post("/applications", buyerOnly, readImage, checkImage, validateBody(applicationSchema), seller.applyAsSeller);
router.get("/applications/mine", verifyToken, seller.getMyApplication);

// Admin
router.get("/applications", adminOnly, seller.getApplications);
router.get("/applications/:id/document", adminOnly, seller.getDocument);
router.get("/", adminOnly, seller.getSellers);
router.patch("/:userId/status", adminOnly, validateBody(reviewSellerSchema), seller.reviewSeller);

export default router;
