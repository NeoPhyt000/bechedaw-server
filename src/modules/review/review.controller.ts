import type { Request, Response } from "express";
import { AppError } from "../../lib/AppError.js";
import { toObjectId } from "../../lib/toObjectId.js";
import * as reviewService from "./review.service.js";
import { pageSchema } from "./review.validation.js";

// "req.user!" is safe in this file: verifyToken always runs before those functions.

// ---------- Public ----------

// Visitors do not need the ids of the order and the buyer.
function hidePrivateIds(reviews: object[]) {
  return reviews.map((review) => ({ ...review, orderId: undefined, reviewerId: undefined }));
}

export async function getTestimonials(req: Request, res: Response) {
  const reviews = await reviewService.findTestimonials();
  res.json({ success: true, data: hidePrivateIds(reviews) });
}

export async function getSellerReviews(req: Request, res: Response) {
  const result = await reviewService.findSellerReviews(toObjectId(req.params.sellerId));
  res.json({ success: true, data: { ...result, items: hidePrivateIds(result.items) } });
}

// ---------- Buyer ----------

export async function getMyReviews(req: Request, res: Response) {
  const reviews = await reviewService.findMyReviews(req.user!._id);
  res.json({ success: true, data: reviews });
}

export async function createReview(req: Request, res: Response) {
  const review = await reviewService.createReview(req.user!._id, req.body);
  res.status(201).json({ success: true, message: "Thank you for your review.", data: review });
}

// ---------- Admin ----------

export async function getAllReviews(req: Request, res: Response) {
  const page = pageSchema.safeParse(req.query.page);
  if (!page.success) throw new AppError(400, "Page is not valid.");

  const result = await reviewService.findAllReviews(page.data);
  res.json({ success: true, data: result });
}

export async function removeReview(req: Request, res: Response) {
  await reviewService.removeReview(toObjectId(req.params.id));
  res.json({ success: true, message: "Review removed." });
}
