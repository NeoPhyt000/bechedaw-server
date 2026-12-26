import type { ObjectId } from "mongodb";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

// One document in the "payments" collection. Every try to pay for an order gets its own document.
export type Payment = {
  _id: ObjectId;
  orderId: ObjectId;
  transactionId: string; // our own unique id, like "BD-3F2A..."
  amount: number; // in BDT
  method: "stripe";
  status: PaymentStatus;
  gatewayResponse: {
    sessionId: string;
    paymentIntentId: string | null;
    paymentStatus: string;
    refundId?: string;
  };
  createdAt: Date;
};
