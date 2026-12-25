import type { ObjectId } from "mongodb";

export type Condition = "new" | "like-new" | "used" | "refurbished";

// pending: waiting for the admin. approved: visible to everyone.
export type ListingStatus = "pending" | "approved" | "rejected" | "sold";

// One document in the "listings" collection.
export type Listing = {
  _id: ObjectId;
  title: string;
  description: string;
  images: string[];
  price: number; // in BDT
  categoryId: ObjectId;
  condition: Condition;
  location: string;
  sellerId: ObjectId;
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  // A deleted listing stays in the database, so old orders can still show it.
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
