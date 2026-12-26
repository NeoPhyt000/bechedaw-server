import type { ObjectId } from "mongodb";

// pending: waiting for payment. confirmed: paid, waiting for the seller to ship.
export type OrderStatus = "pending" | "confirmed" | "shipped" | "delivered" | "cancelled" | "refunded";
export type OrderPaymentStatus = "unpaid" | "paid" | "failed" | "refunded";

export type ShippingAddress = { name: string; phone: string; address: string };

// A buyer can ask once for their money back. The admin approves or declines it.
export type RefundRequest = { reason: string; status: "pending" | "approved" | "declined"; createdAt: Date };

// One document in the "orders" collection.
export type Order = {
  _id: ObjectId;
  buyerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  amount: number; // in BDT, copied from the listing in the database
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  shippingAddress: ShippingAddress;
  refundRequest?: RefundRequest;
  history: { status: OrderStatus; date: Date }[]; // every status change, for the order timeline
  createdAt: Date;
  updatedAt: Date;
};
