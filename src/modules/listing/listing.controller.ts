import type { Request, Response } from "express";
import { AppError } from "../../lib/AppError.js";
import { toObjectId } from "../../lib/toObjectId.js";
import * as listingService from "./listing.service.js";
import { listingStatusSchema } from "./listing.validation.js";

// "req.user!" is safe in this file: verifyToken always runs before those functions.

// ---------- Public ----------

export async function getFeaturedListings(req: Request, res: Response) {
  const listings = await listingService.findFeaturedListings();
  res.json({ success: true, data: listings });
}

export async function getListing(req: Request, res: Response) {
  const listing = await listingService.viewListing(toObjectId(req.params.id));
  res.json({ success: true, data: listing });
}

// ---------- Seller ----------

export async function getMyListings(req: Request, res: Response) {
  const listings = await listingService.findSellerListings(req.user!._id);
  res.json({ success: true, data: listings });
}

export async function getMyListing(req: Request, res: Response) {
  const listing = await listingService.findSellerListing(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, data: listing });
}

export async function createListing(req: Request, res: Response) {
  const listing = await listingService.createListing(req.user!._id, req.body);
  res.status(201).json({ success: true, message: "Listing sent for approval.", data: listing });
}

export async function updateListing(req: Request, res: Response) {
  const listing = await listingService.updateListing(toObjectId(req.params.id), req.user!._id, req.body);
  const message = listing.status === "pending" ? "Listing sent for approval." : "Listing updated.";
  res.json({ success: true, message, data: listing });
}

export async function deleteMyListing(req: Request, res: Response) {
  await listingService.deleteListing(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, message: "Listing deleted." });
}

// ---------- Admin ----------

export async function getAllListings(req: Request, res: Response) {
  const status = listingStatusSchema.safeParse(req.query.status);
  if (!status.success) throw new AppError(400, "Unknown listing status.");

  const listings = await listingService.findAllListings(status.data);
  res.json({ success: true, data: listings });
}

export async function reviewListing(req: Request, res: Response) {
  const listing = await listingService.reviewListing(toObjectId(req.params.id), req.body.status);
  res.json({ success: true, message: `Listing ${listing.status}.`, data: listing });
}

export async function featureListing(req: Request, res: Response) {
  const listing = await listingService.featureListing(toObjectId(req.params.id), req.body.isFeatured);
  const message = listing.isFeatured ? "Listing featured." : "Listing is no longer featured.";
  res.json({ success: true, message, data: listing });
}

export async function deleteAnyListing(req: Request, res: Response) {
  await listingService.deleteListing(toObjectId(req.params.id));
  res.json({ success: true, message: "Listing removed." });
}
