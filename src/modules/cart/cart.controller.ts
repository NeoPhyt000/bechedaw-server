import type { Request, Response } from "express";
import { toObjectId } from "../../lib/toObjectId.js";
import * as cartService from "./cart.service.js";

// "req.user!" is safe in this file: verifyToken always runs before these functions.

export async function getCart(req: Request, res: Response) {
  const listings = await cartService.findCart(req.user!);
  res.json({ success: true, data: listings });
}

export async function addListing(req: Request, res: Response) {
  await cartService.addToCart(req.user!, toObjectId(req.params.listingId));
  res.json({ success: true, message: "Added to your cart." });
}

export async function removeListing(req: Request, res: Response) {
  await cartService.removeFromCart(req.user!._id, toObjectId(req.params.listingId));
  res.json({ success: true, message: "Removed from your cart." });
}
