import { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import { findPublicListings } from "../listing/listing.service.js";
import type { User } from "../user/user.types.js";

const users = db.collection<User>("users");

const MAX_SAVED = 100;

export async function createWishlistIndexes() {
  // Used to find everyone who saved a listing when its price drops.
  await users.createIndex({ wishlist: 1 });
}

// The saved listings, last saved first. Sold ones stay, but hidden and deleted ones are left out.
export async function findWishlist(user: User) {
  const ids = (user.wishlist ?? []).toReversed();
  const listings = await findPublicListings(ids.map((id) => new ObjectId(id)));

  // MongoDB returns its own order, so put them back in the order of the wishlist.
  return ids.flatMap((id) => listings.find((listing) => listing._id.toString() === id) ?? []);
}

export async function addToWishlist(user: User, listingId: ObjectId) {
  const [listing] = await findPublicListings([listingId]);
  if (listing?.status !== "approved") throw new AppError(404, "This product is no longer available.");
  if (listing.sellerId.equals(user._id)) throw new AppError(403, "This is your own product.");
  if ((user.wishlist ?? []).length >= MAX_SAVED) {
    throw new AppError(409, `You can save up to ${MAX_SAVED} products. Remove one first.`);
  }

  // $addToSet never saves the same listing twice.
  await users.updateOne({ _id: user._id }, { $addToSet: { wishlist: listingId.toString() } });
}

export async function removeFromWishlist(userId: ObjectId, listingId: ObjectId) {
  await users.updateOne({ _id: userId }, { $pull: { wishlist: listingId.toString() } });
}
