import { ObjectId, type Filter } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import { contains } from "../../lib/contains.js";
import { closeOpenPayments, findOrderIdsPaidTogether } from "../payment/payment.service.js";
import type { User } from "../user/user.types.js";
import type { Order, OrderStatus } from "./order.types.js";
import type { OrderQuery } from "./order.validation.js";

const orders = db.collection<Order>("orders");

const PAGE_SIZE = 20;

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
// For buyers and sellers, "filter" must have their own id, so they cannot read the orders of other people.
function findWithDetails(filter: Filter<Order>, limit = 100, skip = 0) {
  const person = [{ $project: { name: 1, businessName: 1, profileImage: 1, createdAt: 1 } }];

  return orders
    .aggregate([
      { $match: filter },
      { $sort: { createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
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

export function findBuyerOrders(buyerId: ObjectId, limit?: number) {
  return findWithDetails({ buyerId }, limit);
}

export async function findBuyerOrder(id: ObjectId, buyerId: ObjectId) {
  const [order] = await findWithDetails({ _id: id, buyerId });
  if (!order) throw new AppError(404, "Order not found.");
  return order;
}

// This order, and the other orders from the same cart payment.
export async function findOrdersPaidTogether(id: ObjectId, buyerId: ObjectId) {
  const orderIds = await findOrderIdsPaidTogether(id);
  const found = await findWithDetails({ _id: { $in: orderIds }, buyerId });
  if (found.length === 0) throw new AppError(404, "Order not found.");
  return found;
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

// Works once per order, and only after the buyer has paid.
export async function requestRefund(id: ObjectId, buyerId: ObjectId, reason: string) {
  const order = await orders.findOneAndUpdate(
    { _id: id, buyerId, paymentStatus: "paid", refundRequest: { $exists: false } },
    { $set: { refundRequest: { reason, status: "pending", createdAt: new Date() }, updatedAt: new Date() } }
  );
  if (!order) throw new AppError(409, "You cannot ask for a refund for this order.");
}

// ---------- Seller ----------

// Sellers see an order only after the buyer has paid.
export function findSellerSales(sellerId: ObjectId, limit?: number) {
  return findWithDetails({ sellerId, paymentStatus: { $in: ["paid", "refunded"] } }, limit);
}

export function updateSaleStatus(id: ObjectId, sellerId: ObjectId, status: "shipped" | "delivered") {
  const from = status === "shipped" ? "confirmed" : "shipped";
  return changeStatus({ _id: id, sellerId }, from, status);
}

// ---------- Admin ----------

// The search text is an order id, or the name or email of a buyer or seller.
async function findBySearch(search: string): Promise<Filter<Order>> {
  if (ObjectId.isValid(search) && search.length === 24) return { _id: new ObjectId(search) };

  const people = await db
    .collection<User>("users")
    .find({ $or: [{ name: contains(search) }, { email: contains(search) }] }, { projection: { _id: 1 } })
    .limit(500)
    .toArray();
  const ids = people.map((person) => person._id);
  return { $or: [{ buyerId: { $in: ids } }, { sellerId: { $in: ids } }] };
}

export async function findAllOrders(query: OrderQuery) {
  const filter: Filter<Order> = query.search ? await findBySearch(query.search) : {};
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.refund) filter["refundRequest.status"] = "pending";

  // The dates are days in Bangladesh, which is 6 hours ahead of UTC.
  const dates: { $gte?: Date; $lte?: Date } = {};
  if (query.from) dates.$gte = new Date(`${query.from}T00:00:00.000+06:00`);
  if (query.to) dates.$lte = new Date(`${query.to}T23:59:59.999+06:00`);
  if (query.from || query.to) filter.createdAt = dates;

  const [items, total] = await Promise.all([
    findWithDetails(filter, PAGE_SIZE, (query.page - 1) * PAGE_SIZE),
    orders.countDocuments(filter),
  ]);
  return {
    items,
    pagination: { page: query.page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
  };
}

export async function findAnyOrder(id: ObjectId) {
  const [order] = await findWithDetails({ _id: id });
  if (!order) throw new AppError(404, "Order not found.");
  return order;
}

export async function declineRefund(id: ObjectId) {
  const result = await orders.updateOne(
    { _id: id, "refundRequest.status": "pending" },
    { $set: { "refundRequest.status": "declined", updatedAt: new Date() } }
  );
  if (result.matchedCount === 0) throw new AppError(404, "This order has no open refund request.");
}
