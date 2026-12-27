import type { Request, Response } from "express";
import { toObjectId } from "../../lib/toObjectId.js";
import * as wishlistService from "./wishlist.service.js";

// "req.user!" is safe in this file: verifyToken always runs before these functions.

export async function getWishlist(req: Request, res: Response) {
  const listings = await wishlistService.findWishlist(req.user!);
  res.json({ success: true, data: listings });
}

export async function addListing(req: Request, res: Response) {
  await wishlistService.addToWishlist(req.user!, toObjectId(req.params.listingId));
  res.json({ success: true, message: "Saved to your wishlist." });
}

export async function removeListing(req: Request, res: Response) {
  await wishlistService.removeFromWishlist(req.user!._id, toObjectId(req.params.listingId));
  res.json({ success: true, message: "Removed from your wishlist." });
}
