import { ObjectId, type Filter, type Sort } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import type { Category } from "../category/category.types.js";
import { notify, notifyPriceDrop } from "../notification/notification.service.js";
import type { User } from "../user/user.types.js";
import { buildSearchFilter, sortOptions, type SearchQuery } from "./listing.search.js";
import type { Listing, ListingStatus } from "./listing.types.js";
import type { CreateListingInput, UpdateListingInput } from "./listing.validation.js";

const listings = db.collection<Listing>("listings");

// Indexes make the most common searches fast.
export async function createListingIndexes() {
  await listings.createIndex({ status: 1, createdAt: -1 });
  await listings.createIndex({ status: 1, price: 1 });
  await listings.createIndex({ status: 1, views: -1 });
  await listings.createIndex({ sellerId: 1, createdAt: -1 });
  await listings.createIndex({ categoryId: 1 });
}

// Finds listings and adds the category name and the seller's public details.
// The seller's email and phone are never included.
function findWithDetails(filter: Filter<Listing>, limit = 100, skip = 0, sort: Sort = sortOptions.newest) {
  return listings
    .aggregate([
      { $match: { ...filter, deletedAt: null } },
      { $sort: sort },
      { $skip: skip },
      { $limit: limit },
      {
        $lookup: {
          from: "categories",
          localField: "categoryId",
          foreignField: "_id",
          pipeline: [{ $project: { name: 1 } }],
          as: "category",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "sellerId",
          foreignField: "_id",
          pipeline: [{ $project: { name: 1, businessName: 1, profileImage: 1, createdAt: 1 } }],
          as: "seller",
        },
      },
      // $lookup gives an array with one item, so take that item out.
      { $set: { category: { $first: "$category" }, seller: { $first: "$seller" } } },
      { $unset: "deletedAt" },
    ])
    .toArray();
}

async function checkCategory(categoryId: ObjectId) {
  const category = await db.collection<Category>("categories").findOne({ _id: categoryId, isActive: true });
  if (!category) throw new AppError(400, "This category is not available. Choose another one.");
}

// Searches listings and returns one page. The admin can search every status.
export async function searchListings(query: SearchQuery, status?: ListingStatus) {
  const filter = buildSearchFilter(query);
  if (status) filter.status = status;

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    findWithDetails(filter, query.limit, skip, sortOptions[query.sort]),
    listings.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

// ---------- Public ----------

export function findFeaturedListings() {
  return findWithDetails({ status: "approved", isFeatured: true }, 8);
}

export async function findPublicListing(id: ObjectId) {
  const [listing] = await findWithDetails({ _id: id, status: { $in: ["approved", "sold"] } }, 1);
  if (!listing) throw new AppError(404, "Listing not found.");
  return listing;
}

// For the AI assistant, which needs a few listings at once.
export function findPublicListings(ids: ObjectId[]) {
  return findWithDetails({ _id: { $in: ids }, status: { $in: ["approved", "sold"] } });
}

export async function addView(id: ObjectId) {
  await listings.updateOne({ _id: id, status: "approved", deletedAt: null }, { $inc: { views: 1 } });
}

// ---------- Seller ----------

export function findSellerListings(sellerId: ObjectId) {
  return findWithDetails({ sellerId });
}

export async function findSellerListing(id: ObjectId, sellerId: ObjectId) {
  const listing = await listings.findOne({ _id: id, sellerId, deletedAt: null });
  if (!listing) throw new AppError(404, "Listing not found.");
  return listing;
}

export async function createListing(sellerId: ObjectId, input: CreateListingInput) {
  const categoryId = new ObjectId(input.categoryId);
  await checkCategory(categoryId);

  const now = new Date();
  const listing: Listing = {
    ...input,
    _id: new ObjectId(),
    categoryId,
    sellerId,
    status: "pending",
    isFeatured: false,
    views: 0,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await listings.insertOne(listing);
  return listing;
}

export async function updateListing(id: ObjectId, sellerId: ObjectId, input: UpdateListingInput) {
  const oldListing = await findSellerListing(id, sellerId);
  if (oldListing.status === "sold") throw new AppError(409, "A sold listing cannot be edited.");

  const { categoryId, ...otherFields } = input;
  const changes: Partial<Listing> = { ...otherFields };
  if (categoryId) {
    changes.categoryId = new ObjectId(categoryId);
    await checkCategory(changes.categoryId);
  }

  // A new price is fine, but any other change must be checked by the admin again.
  // Otherwise a seller could get a phone approved and then change it to something else.
  const newListing = { ...oldListing, ...changes };
  const onlyPriceChanged =
    JSON.stringify({ ...newListing, price: 0 }) === JSON.stringify({ ...oldListing, price: 0 });
  const status = oldListing.status === "approved" && onlyPriceChanged ? "approved" : "pending";

  // updatedAt in the filter makes sure nobody changed the listing in the meantime.
  const listing = await listings.findOneAndUpdate(
    { _id: id, sellerId, deletedAt: null, updatedAt: oldListing.updatedAt, status: oldListing.status },
    { $set: { ...changes, status, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!listing) throw new AppError(409, "This listing was just changed. Refresh and try again.");

  // Only for a live listing. People cannot open one that waits for the admin.
  if (listing.status === "approved" && listing.price < oldListing.price) {
    await notifyPriceDrop(listing, oldListing.price);
  }
  return listing;
}

// ---------- Admin ----------

// A listing can go live only while its seller is approved and not banned.
async function checkSeller(listingId: ObjectId) {
  const listing = await listings.findOne({ _id: listingId });
  const seller = await db
    .collection<User>("users")
    .findOne({ _id: listing?.sellerId, sellerStatus: "approved", isBanned: false });
  if (listing && !seller) throw new AppError(409, "This seller is not approved, so the listing cannot go live.");
}

export async function reviewListing(id: ObjectId, status: "approved" | "rejected") {
  if (status === "approved") await checkSeller(id);

  // "before" gives the old listing, so we can see if the status really changed.
  const oldListing = await listings.findOneAndUpdate(
    { _id: id, deletedAt: null, status: { $ne: "sold" } },
    { $set: { status, updatedAt: new Date() } },
    { returnDocument: "before" }
  );
  if (!oldListing) throw new AppError(404, "Listing not found, or it is already sold.");

  if (oldListing.status !== status) {
    await notify({
      userId: oldListing.sellerId,
      title: `Listing ${status}`,
      message:
        status === "approved"
          ? `"${oldListing.title}" is now live on Bechedaw.`
          : `"${oldListing.title}" was not approved. You can edit it and send it again.`,
      link: "/dashboard/seller/listings",
    });
  }
  return { ...oldListing, status };
}

export async function featureListing(id: ObjectId, isFeatured: boolean) {
  const listing = await listings.findOneAndUpdate(
    { _id: id, deletedAt: null, status: "approved" },
    { $set: { isFeatured } },
    { returnDocument: "after" }
  );
  if (!listing) throw new AppError(404, "Only approved listings can be featured.");
  return listing;
}

// ---------- Seller and admin ----------

// With a sellerId, it deletes only that seller's own listing. The admin sends no sellerId.
export async function deleteListing(id: ObjectId, sellerId?: ObjectId) {
  const filter: Filter<Listing> = { _id: id, deletedAt: null };
  if (sellerId) filter.sellerId = sellerId;

  const result = await listings.updateOne(filter, { $set: { deletedAt: new Date() } });
  if (result.matchedCount === 0) throw new AppError(404, "Listing not found.");
}
