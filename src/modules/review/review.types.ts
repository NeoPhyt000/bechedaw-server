import type { ObjectId } from "mongodb";

// One document in the "reviews" collection.
export type Review = {
  _id: ObjectId;
  orderId: ObjectId; // unique, so an order can be reviewed only once
  reviewerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  rating: number; // 1 to 5
  comment: string;
  // A review removed by the admin stays in the database, so the buyer cannot post it again.
  isRemoved: boolean;
  createdAt: Date;
};
