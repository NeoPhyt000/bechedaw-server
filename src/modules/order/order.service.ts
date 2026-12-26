import type { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import type { Order } from "./order.types.js";

const orders = db.collection<Order>("orders");

export async function createOrderIndexes() {
  // A buyer can have only one unpaid order for the same listing.
  await orders.createIndex(
    { buyerId: 1, listingId: 1 },
    { unique: true, partialFilterExpression: { status: "pending" } }
  );
  await orders.createIndex({ buyerId: 1, createdAt: -1 });
  await orders.createIndex({ sellerId: 1, createdAt: -1 });
}

// Returns the order with its listing, only when it belongs to this buyer.
export async function findBuyerOrder(id: ObjectId, buyerId: ObjectId) {
  const [order] = await orders
    .aggregate([
      { $match: { _id: id, buyerId } },
      {
        $lookup: {
          from: "listings",
          localField: "listingId",
          foreignField: "_id",
          pipeline: [{ $project: { title: 1, images: 1 } }],
          as: "listing",
        },
      },
      // $lookup gives an array with one item, so take that item out.
      { $set: { listing: { $first: "$listing" } } },
    ])
    .toArray();
  if (!order) throw new AppError(404, "Order not found.");
  return order;
}
