import type { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import { closeOpenPayments } from "../payment/payment.service.js";
import type { Order, OrderStatus } from "./order.types.js";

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

// Finds orders and adds the listing, the buyer, the seller, the payment and the review.
// "filter" always has a buyerId or a sellerId, so nobody can read the orders of other people.
function findWithDetails(filter: object) {
  const person = [{ $project: { name: 1, businessName: 1, profileImage: 1, createdAt: 1 } }];

  return orders
    .aggregate([
      { $match: filter },
      { $sort: { createdAt: -1 } },
      { $limit: 100 },
      {
        $lookup: {
          from: "listings",
          localField: "listingId",
          foreignField: "_id",
          pipeline: [{ $project: { title: 1, images: 1 } }],
          as: "listing",
        },
      },
      { $lookup: { from: "users", localField: "buyerId", foreignField: "_id", pipeline: person, as: "buyer" } },
      { $lookup: { from: "users", localField: "sellerId", foreignField: "_id", pipeline: person, as: "seller" } },
      {
        $lookup: {
          from: "payments",
          localField: "_id",
          foreignField: "orderId",
          pipeline: [
            { $match: { status: { $in: ["paid", "refunded"] } } },
            { $project: { transactionId: 1, method: 1, status: 1 } },
          ],
          as: "payment",
        },
      },
      {
        $lookup: {
          from: "reviews",
          localField: "_id",
          foreignField: "orderId",
          pipeline: [{ $project: { rating: 1, comment: 1, isRemoved: 1, createdAt: 1 } }],
          as: "review",
        },
      },
      // $lookup gives an array with one item, so take that item out.
      {
        $set: {
          listing: { $first: "$listing" },
          buyer: { $first: "$buyer" },
          seller: { $first: "$seller" },
          payment: { $first: "$payment" },
          review: { $first: "$review" },
        },
      },
    ])
    .toArray();
}

// Moves an order to its next status. It works only when the order still has the "from" status.
async function changeStatus(filter: Partial<Order>, from: OrderStatus, to: OrderStatus) {
  const now = new Date();
  const order = await orders.findOneAndUpdate(
    { ...filter, status: from },
    { $set: { status: to, updatedAt: now }, $push: { history: { status: to, date: now } } },
    { returnDocument: "after" }
  );
  if (order) return order;

  const oldOrder = await orders.findOne(filter);
  if (!oldOrder) throw new AppError(404, "Order not found.");
  throw new AppError(409, `This order is ${oldOrder.status}, so it cannot be marked as ${to}.`);
}

// ---------- Buyer ----------

export function findBuyerOrders(buyerId: ObjectId) {
  return findWithDetails({ buyerId });
}

export async function findBuyerOrder(id: ObjectId, buyerId: ObjectId) {
  const [order] = await findWithDetails({ _id: id, buyerId });
  if (!order) throw new AppError(404, "Order not found.");
  return order;
}

export function markReceived(id: ObjectId, buyerId: ObjectId) {
  return changeStatus({ _id: id, buyerId }, "shipped", "delivered");
}

// Only an unpaid order can be cancelled by the buyer.
export async function cancelOrder(id: ObjectId, buyerId: ObjectId) {
  const order = await orders.findOne({ _id: id, buyerId, status: "pending" });
  if (order) await closeOpenPayments(id); // the old Stripe page must stop working
  return changeStatus({ _id: id, buyerId }, "pending", "cancelled");
}

// ---------- Seller ----------

// Sellers see an order only after the buyer has paid.
export function findSellerSales(sellerId: ObjectId) {
  return findWithDetails({ sellerId, paymentStatus: { $in: ["paid", "refunded"] } });
}

export function updateSaleStatus(id: ObjectId, sellerId: ObjectId, status: "shipped" | "delivered") {
  const from = status === "shipped" ? "confirmed" : "shipped";
  return changeStatus({ _id: id, sellerId }, from, status);
}
