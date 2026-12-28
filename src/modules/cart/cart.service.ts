import { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import { findPublicListings } from "../listing/listing.service.js";
import type { User } from "../user/user.types.js";

const users = db.collection<User>("users");

export const MAX_CART_ITEMS = 10;

// The products in the cart, last added first. Sold ones stay, so the buyer can see what happened.
export async function findCart(user: User) {
  const ids = (user.cart ?? []).toReversed();
  const listings = await findPublicListings(ids.map((id) => new ObjectId(id)));

  // Hidden and deleted products leave the cart, so the number in the navbar stays right.
  const missingIds = ids.filter((id) => !listings.some((listing) => listing._id.toString() === id));
  if (missingIds.length > 0) {
    await users.updateOne({ _id: user._id }, { $pull: { cart: { $in: missingIds } } });
  }

  // MongoDB returns its own order, so put them back in the order of the cart.
  return ids.flatMap((id) => listings.find((listing) => listing._id.toString() === id) ?? []);
}

export async function addToCart(user: User, listingId: ObjectId) {
  const [listing] = await findPublicListings([listingId]);
  if (listing?.status !== "approved") throw new AppError(404, "This product is no longer available.");
  if (listing.sellerId.equals(user._id)) throw new AppError(403, "You cannot buy your own product.");
  if ((user.cart ?? []).length >= MAX_CART_ITEMS) {
    throw new AppError(409, `Your cart can hold up to ${MAX_CART_ITEMS} products. Remove one first.`);
  }

  // Every product is one of a kind, so there is no quantity. $addToSet never adds it twice.
  await users.updateOne({ _id: user._id }, { $addToSet: { cart: listingId.toString() } });
}

export async function removeFromCart(userId: ObjectId, listingId: ObjectId) {
  await users.updateOne({ _id: userId }, { $pull: { cart: listingId.toString() } });
}
