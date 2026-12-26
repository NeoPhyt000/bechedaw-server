import type { Binary, ObjectId } from "mongodb";
import type { SellerStatus } from "../user/user.types.js";

// One document in the "sellerApplications" collection.
export type SellerApplication = {
  _id: ObjectId;
  userId: ObjectId;
  businessName: string;
  businessDescription: string;
  // A photo of the NID or another document. It is private, so it is kept in our own
  // database and not on imgbb, where anyone with the link could open it.
  nidOrDocument: { type: string; file: Binary } | null;
  status: SellerStatus;
  reviewedBy: ObjectId | null;
  reviewedAt: Date | null;
  createdAt: Date;
};
