import type { ObjectId } from "mongodb";

export type Role = "admin" | "user" | "seller";
export type SellerStatus = "pending" | "approved" | "rejected";

// One document in the "users" collection.
// The password is not here: BetterAuth stores it hashed in "accounts".
export type User = {
  _id: ObjectId;
  name: string;
  email: string;
  profileImage?: string | null;
  phone?: string | null;
  address?: string | null;
  role: Role;
  sellerStatus?: SellerStatus | null;
  businessName?: string | null;
  businessDescription?: string | null;
  isBanned: boolean;
  wishlist: string[];
  cart?: string[]; // ids of the listings in the cart
  createdAt: Date;
  updatedAt: Date;
};
