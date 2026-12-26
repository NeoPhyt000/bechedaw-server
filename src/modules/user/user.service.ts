import type { Filter, ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import { contains } from "../../lib/contains.js";
import { findSellerListings } from "../listing/listing.service.js";
import { findBuyerOrders, findSellerSales } from "../order/order.service.js";
import { hideListings } from "../seller/seller.service.js";
import type { User } from "./user.types.js";
import type { UpdateProfileInput, UserQuery } from "./user.validation.js";

const users = db.collection<User>("users");

const PAGE_SIZE = 20;

export async function updateProfile(user: User, input: UpdateProfileInput) {
  const { businessName, businessDescription, ...personalInfo } = input;
  const changes: Partial<User> = { ...personalInfo, updatedAt: new Date() };

  // Buyers and admins have no business, so these fields are ignored for them.
  if (user.role === "seller") {
    if (businessName !== undefined) changes.businessName = businessName;
    if (businessDescription !== undefined) changes.businessDescription = businessDescription;
  }

  return users.findOneAndUpdate({ _id: user._id }, { $set: changes }, { returnDocument: "after" });
}

// ---------- Admin ----------

// Finds buyer accounts. Sellers have their own list in the seller module.
export async function findBuyers({ search, status, page }: UserQuery) {
  const filter: Filter<User> = { role: "user" };
  if (status) filter.isBanned = status === "banned";
  if (search) filter.$or = [{ name: contains(search) }, { email: contains(search) }];

  const [items, total] = await Promise.all([
    users
      .find(filter, { projection: { wishlist: 0 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray(),
    users.countDocuments(filter),
  ]);
  return { items, pagination: { page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) } };
}

// One account with everything the admin needs to know about it.
export async function findUserDetails(id: ObjectId) {
  const user = await users.findOne({ _id: id }, { projection: { wishlist: 0 } });
  if (!user) throw new AppError(404, "User not found.");

  const isSeller = user.role === "seller";
  const [orders, listings, sales] = await Promise.all([
    findBuyerOrders(id),
    isSeller ? findSellerListings(id) : [],
    isSeller ? findSellerSales(id) : [],
  ]);
  return { user, orders, listings, sales };
}

export async function setBan(id: ObjectId, isBanned: boolean) {
  // An admin can never be banned, so nobody can lock the admin out.
  const user = await users.findOneAndUpdate(
    { _id: id, role: { $ne: "admin" } },
    { $set: { isBanned, updatedAt: new Date() } }
  );
  if (!user) throw new AppError(404, "User not found, or this is an admin account.");

  if (isBanned) {
    await db.collection("sessions").deleteMany({ userId: id }); // logs the person out everywhere
    await hideListings(id);
  }
}
