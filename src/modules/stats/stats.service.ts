import type { Document, ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { getFirstDate, getLastMonths, monthOf } from "../../lib/months.js";
import { findBuyerOrders, findSellerSales } from "../order/order.service.js";
import { findMyReviews } from "../review/review.service.js";
import type { User } from "../user/user.types.js";
import { findWishlist } from "../wishlist/wishlist.service.js";

// All numbers on the dashboards are calculated here with MongoDB aggregation pipelines.

const RECENT = 5;

const users = db.collection("users");
const listings = db.collection("listings");
const orders = db.collection("orders");
const applications = db.collection("sellerApplications");

// A month without any data is missing in the MongoDB result, so add it with zeros.
function fillMonths(rows: Document[], emptyRow: Record<string, number>) {
  return getLastMonths().map((month) => {
    const row = rows.find((item) => item._id === month);
    return { month, ...emptyRow, ...row, _id: undefined };
  });
}

// Counts documents for every value of a field, for example { approved: 4, pending: 2 }
async function countBy(collection: typeof listings, field: string, filter: Document) {
  const rows = await collection
    .aggregate([{ $match: filter }, { $group: { _id: `$${field}`, total: { $sum: 1 } } }])
    .toArray();
  return Object.fromEntries(rows.map((row) => [row._id, row.total as number]));
}

async function getListingCounts(filter: Document = {}) {
  const counts = await countBy(listings, "status", { ...filter, deletedAt: null });
  const { approved = 0, pending = 0, sold = 0, rejected = 0 } = counts;
  return { active: approved, pending, sold, rejected, total: approved + pending + sold + rejected };
}

// Only paid orders count as revenue. Refunded orders do not.
const paidAmount = { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] };

async function getOrderTotals(filter: Document) {
  const [totals] = await orders
    .aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          revenue: { $sum: paidAmount },
          toShip: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] } },
        },
      },
      { $project: { _id: 0 } },
    ])
    .toArray();
  return { orders: 0, revenue: 0, toShip: 0, ...totals };
}

async function getMonthlyOrders(filter: Document) {
  const rows = await orders
    .aggregate([
      { $match: { ...filter, createdAt: { $gte: getFirstDate() } } },
      { $group: { _id: monthOf("$createdAt"), orders: { $sum: 1 }, revenue: { $sum: paidAmount } } },
      { $sort: { _id: 1 } },
    ])
    .toArray();
  return fillMonths(rows, { orders: 0, revenue: 0 });
}

// ---------- Buyer ----------

export async function getBuyerStats(buyer: User) {
  const [totals, recentOrders, recentReviews, wishlist] = await Promise.all([
    getOrderTotals({ buyerId: buyer._id }),
    findBuyerOrders(buyer._id, RECENT),
    findMyReviews(buyer._id, RECENT),
    findWishlist(buyer),
  ]);

  return {
    totalOrders: totals.orders,
    totalSpent: totals.revenue,
    wishlistCount: wishlist.length,
    recentOrders,
    recentReviews,
  };
}

// ---------- Seller ----------

export async function getSellerStats(sellerId: ObjectId) {
  // A seller only receives orders that were paid.
  const received = { sellerId, paymentStatus: { $in: ["paid", "refunded"] } };

  const [listingCounts, totals, monthly, recentOrders] = await Promise.all([
    getListingCounts({ sellerId }),
    getOrderTotals(received),
    getMonthlyOrders(received),
    findSellerSales(sellerId, RECENT),
  ]);

  return {
    listings: listingCounts,
    totalOrders: totals.orders,
    totalRevenue: totals.revenue,
    pendingShipments: totals.toShip,
    monthly,
    recentOrders,
  };
}

// ---------- Admin ----------

async function getMonthlyListings() {
  const rows = await listings
    .aggregate([
      { $match: { createdAt: { $gte: getFirstDate() } } },
      { $group: { _id: monthOf("$createdAt"), listings: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ])
    .toArray();
  return fillMonths(rows, { listings: 0 });
}

// How many seller applications were approved and rejected each month.
async function getMonthlyApplications() {
  const countStatus = (status: string) => ({ $sum: { $cond: [{ $eq: ["$status", status] }, 1, 0] } });

  const rows = await applications
    .aggregate([
      { $match: { reviewedAt: { $gte: getFirstDate() } } },
      {
        $group: {
          _id: monthOf("$reviewedAt"),
          approved: countStatus("approved"),
          rejected: countStatus("rejected"),
        },
      },
      { $sort: { _id: 1 } },
    ])
    .toArray();
  return fillMonths(rows, { approved: 0, rejected: 0 });
}

function getPopularCategories() {
  return listings
    .aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: "$categoryId", total: { $sum: 1 } } },
      { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "category" } },
      { $project: { _id: 0, name: { $ifNull: [{ $first: "$category.name" }, "Other"] }, total: 1 } },
      { $sort: { total: -1, name: 1 } },
      { $limit: 6 },
    ])
    .toArray();
}

// The sellers with the highest revenue, with their listings, orders and revenue.
function getTopSellers() {
  return orders
    .aggregate([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: "$sellerId", orders: { $sum: 1 }, revenue: { $sum: "$amount" } } },
      { $sort: { revenue: -1 } },
      { $limit: RECENT },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "seller" } },
      {
        $lookup: {
          from: "listings",
          localField: "_id",
          foreignField: "sellerId",
          pipeline: [{ $match: { deletedAt: null } }, { $project: { _id: 1 } }],
          as: "listings",
        },
      },
      {
        $project: {
          name: { $ifNull: [{ $first: "$seller.businessName" }, { $first: "$seller.name" }] },
          listings: { $size: "$listings" },
          orders: 1,
          revenue: 1,
        },
      },
    ])
    .toArray();
}

export async function getAdminStats() {
  const [
    totalUsers,
    sellerCounts,
    listingCounts,
    totals,
    pendingApplications,
    monthlyOrders,
    monthlyListings,
    monthlyApplications,
    popularCategories,
    topSellers,
  ] = await Promise.all([
    users.countDocuments({ role: "user" }),
    countBy(users, "sellerStatus", { role: "seller" }),
    getListingCounts(),
    getOrderTotals({}),
    applications.countDocuments({ status: "pending" }),
    getMonthlyOrders({}),
    getMonthlyListings(),
    getMonthlyApplications(),
    getPopularCategories(),
    getTopSellers(),
  ]);

  const { approved = 0, pending = 0 } = sellerCounts;
  return {
    totalUsers,
    sellers: { approved, pending, total: approved + pending },
    listings: listingCounts,
    totalOrders: totals.orders,
    totalRevenue: totals.revenue,
    pendingApplications,
    monthlyOrders,
    monthlyListings,
    monthlyApplications,
    popularCategories,
    topSellers,
  };
}
