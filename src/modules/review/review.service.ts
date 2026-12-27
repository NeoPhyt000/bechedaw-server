import { MongoServerError, ObjectId, type Filter } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import type { Order } from "../order/order.types.js";
import type { Review } from "./review.types.js";
import type { CreateReviewInput } from "./review.validation.js";

const reviews = db.collection<Review>("reviews");
const orders = db.collection<Order>("orders");

const PAGE_SIZE = 20;

export async function createReviewIndexes() {
  // The database itself refuses a second review for the same order.
  await reviews.createIndex({ orderId: 1 }, { unique: true });
  await reviews.createIndex({ sellerId: 1, createdAt: -1 });
  await reviews.createIndex({ reviewerId: 1, createdAt: -1 });
}

// Finds reviews and adds the listing title, the reviewer and the seller. Emails are never included.
function findWithDetails(filter: Filter<Review>, limit: number, skip = 0) {
  const person = [{ $project: { name: 1, businessName: 1, profileImage: 1 } }];

  return reviews
    .aggregate([
      { $match: { ...filter, isRemoved: false } },
      { $sort: { createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      {
        $lookup: {
          from: "listings",
          localField: "listingId",
          foreignField: "_id",
          pipeline: [{ $project: { title: 1 } }],
          as: "listing",
        },
      },
      { $lookup: { from: "users", localField: "reviewerId", foreignField: "_id", pipeline: person, as: "reviewer" } },
      { $lookup: { from: "users", localField: "sellerId", foreignField: "_id", pipeline: person, as: "seller" } },
      // $lookup gives an array with one item, so take that item out.
      {
        $set: {
          listing: { $first: "$listing" },
          reviewer: { $first: "$reviewer" },
          seller: { $first: "$seller" },
        },
      },
    ])
    .toArray();
}

// ---------- Public ----------

// The newest good reviews, for the homepage.
export function findTestimonials() {
  return findWithDetails({ rating: { $gte: 4 } }, 3);
}

// The average rating of a seller and their newest reviews.
export async function findSellerReviews(sellerId: ObjectId) {
  const [items, [stats]] = await Promise.all([
    findWithDetails({ sellerId }, 10),
    reviews
      .aggregate([
        { $match: { sellerId, isRemoved: false } },
        { $group: { _id: null, average: { $avg: "$rating" }, total: { $sum: 1 } } },
        { $project: { _id: 0, average: { $round: ["$average", 1] }, total: 1 } },
      ])
      .toArray(),
  ]);

  return { average: stats?.average ?? 0, total: stats?.total ?? 0, items };
}

// ---------- Buyer ----------

export function findMyReviews(reviewerId: ObjectId, limit = 100) {
  return findWithDetails({ reviewerId }, limit);
}

export async function createReview(reviewerId: ObjectId, input: CreateReviewInput) {
  const order = await orders.findOne({ _id: new ObjectId(input.orderId), buyerId: reviewerId });
  if (!order) throw new AppError(404, "Order not found.");
  if (order.status !== "delivered") throw new AppError(409, "You can review an order after it is delivered.");

  const review: Review = {
    _id: new ObjectId(),
    orderId: order._id,
    reviewerId,
    sellerId: order.sellerId,
    listingId: order.listingId,
    rating: input.rating,
    comment: input.comment,
    isRemoved: false,
    createdAt: new Date(),
  };

  try {
    await reviews.insertOne(review);
  } catch (error) {
    // MongoDB uses error code 11000 when a unique value already exists.
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new AppError(409, "You have already reviewed this order.");
    }
    throw error;
  }
  return review;
}

// ---------- Admin ----------

export async function findAllReviews(page: number) {
  const [items, total] = await Promise.all([
    findWithDetails({}, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    reviews.countDocuments({ isRemoved: false }),
  ]);
  return { items, pagination: { page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) } };
}

export async function removeReview(id: ObjectId) {
  const result = await reviews.updateOne({ _id: id, isRemoved: false }, { $set: { isRemoved: true } });
  if (result.matchedCount === 0) throw new AppError(404, "Review not found.");
}
