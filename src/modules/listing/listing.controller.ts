import type { Request, Response } from "express";
import { AppError } from "../../lib/AppError.js";
import { toObjectId } from "../../lib/toObjectId.js";
import * as listingService from "./listing.service.js";
import { searchSchema } from "./listing.search.js";
import { listingStatusSchema } from "./listing.validation.js";

// "req.user!" is safe in this file: verifyToken always runs before those functions.

// Checks the search options in the URL, like ?search=iphone&maxPrice=30000&page=2
function readSearchQuery(req: Request) {
  const result = searchSchema.safeParse(req.query);
  if (!result.success) throw new AppError(400, result.error.issues[0].message);
  return result.data;
}

// ---------- Public ----------

export async function getListings(req: Request, res: Response) {
  const result = await listingService.searchListings(readSearchQuery(req), "approved");
  res.json({ success: true, data: result });
}

export async function getFeaturedListings(req: Request, res: Response) {
  const listings = await listingService.findFeaturedListings();
  res.json({ success: true, data: listings });
}

export async function getListing(req: Request, res: Response) {
  const listing = await listingService.findPublicListing(toObjectId(req.params.id));
  res.json({ success: true, data: listing });
}

// Separate from getListing, because browsers can load a page early without showing it.
export async function addView(req: Request, res: Response) {
  await listingService.addView(toObjectId(req.params.id));
  res.json({ success: true });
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

  const result = await listingService.searchListings(readSearchQuery(req), status.data);
  res.json({ success: true, data: result });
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
