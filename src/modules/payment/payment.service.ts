import { randomUUID } from "node:crypto";
import { MongoServerError, ObjectId, type Filter } from "mongodb";
import type Stripe from "stripe";
import { client, db } from "../../config/db.js";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/AppError.js";
import { contains } from "../../lib/contains.js";
import { stripe } from "../../lib/stripe.js";
import type { Listing } from "../listing/listing.types.js";
import { notify } from "../notification/notification.service.js";
import type { Order } from "../order/order.types.js";
import type { User } from "../user/user.types.js";
import type { Payment } from "./payment.types.js";
import type { CheckoutInput, PaymentQuery } from "./payment.validation.js";

const payments = db.collection<Payment>("payments");
const orders = db.collection<Order>("orders");
const listings = db.collection<Listing>("listings");

const PAGE_SIZE = 20;

export async function createPaymentIndexes() {
  await payments.createIndex({ transactionId: 1 }, { unique: true });
  await payments.createIndex({ "gatewayResponse.sessionId": 1 }, { unique: true });
  // The database itself refuses a second successful payment for the same order.
  await payments.createIndex(
    { orderId: 1 },
    { unique: true, partialFilterExpression: { status: "paid" } }
  );
}

// ---------- Step 1: the buyer goes to the Stripe page ----------

async function findListingToBuy(listingId: ObjectId, buyer: User) {
  const listing = await listings.findOne({ _id: listingId, status: "approved", deletedAt: null });
  if (!listing) throw new AppError(409, "This product is no longer available.");
  if (listing.sellerId.equals(buyer._id)) throw new AppError(403, "You cannot buy your own product.");
  return listing;
}

// The buyer may have opened the Stripe page before. Close it, so only the newest one can be paid.
export async function closeOpenPayments(orderId: ObjectId) {
  const oldPayments = await payments.find({ orderId, status: "pending" }).toArray();

  for (const payment of oldPayments) {
    const session = await stripe.checkout.sessions.retrieve(payment.gatewayResponse.sessionId);
    if (session.status === "open") await stripe.checkout.sessions.expire(session.id);

    const status = await confirmPayment(session.id);
    if (status !== "failed") throw new AppError(409, "You have already paid for this order.");
  }
}

// Creates the order, or updates the unpaid one this buyer already has for the listing.
async function saveOrder(listing: Listing, buyer: User, input: CheckoutInput) {
  const now = new Date();

  try {
    const order = await orders.findOneAndUpdate(
      { buyerId: buyer._id, listingId: listing._id, status: "pending" },
      {
        $set: {
          sellerId: listing.sellerId,
          amount: listing.price,
          paymentStatus: "unpaid",
          shippingAddress: input.shippingAddress,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now, history: [{ status: "pending", date: now }] },
      },
      { upsert: true, returnDocument: "after" }
    );
    return order!; // with upsert there is always an order
  } catch (error) {
    // 11000 means two requests came at the same moment, and the other one made the order.
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new AppError(409, "Your payment page is already opening. Please wait a moment.");
    }
    throw error;
  }
}

// Saves the order and returns the link of the Stripe page.
export async function startCheckout(buyer: User, input: CheckoutInput) {
  const listing = await findListingToBuy(new ObjectId(input.listingId), buyer);

  const oldOrder = await orders.findOne({ buyerId: buyer._id, listingId: listing._id, status: "pending" });
  if (oldOrder) await closeOpenPayments(oldOrder._id);

  const order = await saveOrder(listing, buyer, input);
  const transactionId = `BD-${randomUUID().toUpperCase()}`;
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    allowed_payment_method_types: ["card"],
    adaptive_pricing: { enabled: false }, // always show the price in BDT
    customer_email: buyer.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "bdt",
          unit_amount: order.amount * 100, // Stripe counts in poisha
          product_data: { name: listing.title, images: listing.images.slice(0, 1) },
        },
      },
    ],
    metadata: { orderId: order._id.toString(), transactionId },
    expires_at: Math.floor(Date.now() / 1000) + 35 * 60, // the Stripe page works for 35 minutes
    success_url: `${env.clientUrl}/api/v1/payments/callback?orderId=${order._id}&sessionId={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.clientUrl}/checkout/${listing._id}`,
  });

  await payments.insertOne({
    _id: new ObjectId(),
    orderId: order._id,
    transactionId,
    amount: order.amount,
    method: "stripe",
    status: "pending",
    gatewayResponse: { sessionId: session.id, paymentIntentId: null, paymentStatus: session.payment_status },
    createdAt: new Date(),
  });

  return session.url;
}

// ---------- Step 2: Stripe says the buyer is finished, so we check it ourselves ----------

// Saves the payment, the order, the listing and the notifications together: either all of them or none.
// Returns false when somebody else bought the product first.
async function completeOrder(payment: Payment, gatewayResponse: Payment["gatewayResponse"]) {
  const updatedAt = new Date();

  return client.withSession((dbSession) =>
    dbSession.withTransaction(async () => {
      const options = { session: dbSession };

      // Only the first request can change "pending" to "paid". Later ones stop here.
      const paid = await payments.updateOne(
        { _id: payment._id, status: "pending" },
        { $set: { status: "paid", gatewayResponse } },
        options
      );
      if (paid.matchedCount === 0) return true;

      const order = await orders.findOneAndUpdate(
        { _id: payment.orderId, status: "pending" },
        {
          $set: { status: "confirmed", paymentStatus: "paid", updatedAt },
          $push: { history: { status: "confirmed", date: updatedAt } },
        },
        options
      );
      const listing = await listings.findOneAndUpdate(
        { _id: order?.listingId, status: "approved", deletedAt: null },
        { $set: { status: "sold", isFeatured: false, updatedAt } },
        options
      );

      if (!order || !listing) {
        await dbSession.abortTransaction(); // undo everything above
        return false;
      }

      await notify(
        {
          userId: order.sellerId,
          title: "New order",
          message: `"${listing.title}" was sold and paid for. Please ship it to the buyer.`,
          link: "/dashboard/seller/sales",
        },
        dbSession
      );
      await notify(
        {
          userId: order.buyerId,
          title: "Payment successful",
          message: `Your payment for "${listing.title}" was received, and the order is confirmed.`,
          link: `/payment/${order._id}`,
        },
        dbSession
      );
      return true;
    })
  );
}

// Gives the money back when the product was already sold to somebody else.
async function refundUnavailable(payment: Payment, gatewayResponse: Payment["gatewayResponse"]) {
  // With the same idempotencyKey, Stripe never refunds the same payment twice.
  const refund = await stripe.refunds.create(
    { payment_intent: gatewayResponse.paymentIntentId! },
    { idempotencyKey: `refund-${payment.transactionId}` }
  );

  await payments.updateOne(
    { _id: payment._id, status: "pending" },
    { $set: { status: "refunded", gatewayResponse: { ...gatewayResponse, refundId: refund.id } } }
  );
  const updatedAt = new Date();
  await orders.updateOne(
    { _id: payment.orderId, status: "pending" },
    {
      $set: { status: "refunded", paymentStatus: "refunded", updatedAt },
      $push: { history: { status: "refunded", date: updatedAt } },
    }
  );
}

function getPaymentIntentId(session: Stripe.Checkout.Session) {
  const intent = session.payment_intent;
  return typeof intent === "string" ? intent : (intent?.id ?? null);
}

// Asks Stripe about this payment and updates our database. It is safe to run it many times.
export async function confirmPayment(sessionId: string) {
  const payment = await payments.findOne({ "gatewayResponse.sessionId": sessionId });
  if (!payment) throw new AppError(404, "Payment not found.");
  if (payment.status !== "pending") return payment.status;

  // Never trust the browser: read the real result from Stripe.
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const gatewayResponse = {
    sessionId,
    paymentIntentId: getPaymentIntentId(session),
    paymentStatus: session.payment_status,
  };

  if (session.status === "expired") {
    await payments.updateOne({ _id: payment._id, status: "pending" }, { $set: { status: "failed", gatewayResponse } });
    await orders.updateOne(
      { _id: payment.orderId, status: "pending" },
      { $set: { paymentStatus: "failed", updatedAt: new Date() } }
    );
    return "failed";
  }
  if (session.payment_status !== "paid") return "pending";

  if (session.currency !== "bdt" || session.amount_total !== payment.amount * 100) {
    throw new AppError(409, "The paid amount does not match the order.");
  }

  const isCompleted = await completeOrder(payment, gatewayResponse);
  if (!isCompleted) await refundUnavailable(payment, gatewayResponse);

  const savedPayment = await payments.findOne({ _id: payment._id });
  return savedPayment!.status;
}

// For a buyer who paid but closed the browser before coming back to our website.
export async function checkOrderPayments(orderId: ObjectId, buyerId: ObjectId) {
  const order = await orders.findOne({ _id: orderId, buyerId });
  if (!order) throw new AppError(404, "Order not found.");

  const pendingPayments = await payments.find({ orderId, status: "pending" }).toArray();
  for (const payment of pendingPayments) {
    await confirmPayment(payment.gatewayResponse.sessionId);
  }
}

// ---------- Webhook ----------

// Stripe calls us directly, even when the buyer closes the browser after paying.
export async function handleWebhook(body: Buffer, signature: string) {
  if (!env.stripeWebhookSecret) throw new AppError(503, "The Stripe webhook is not set up.");

  let event: Stripe.Event;
  try {
    // Checks that the message really comes from Stripe.
    event = stripe.webhooks.constructEvent(body, signature, env.stripeWebhookSecret);
  } catch {
    throw new AppError(400, "Invalid Stripe signature.");
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.expired") {
    await confirmPayment(event.data.object.id);
  }
}

// ---------- Admin ----------

// Sends the full amount back to the buyer's card, then updates our database.
export async function refundOrder(orderId: ObjectId) {
  const payment = await payments.findOne({ orderId, status: "paid" });
  if (!payment) throw new AppError(409, "This order has no payment to refund.");

  // With the same idempotencyKey, Stripe never refunds the same payment twice.
  const refund = await stripe.refunds.create(
    { payment_intent: payment.gatewayResponse.paymentIntentId! },
    { idempotencyKey: `refund-${payment.transactionId}` }
  );

  const updatedAt = new Date();
  await client.withSession((dbSession) =>
    dbSession.withTransaction(async () => {
      const options = { session: dbSession };

      await payments.updateOne(
        { _id: payment._id },
        { $set: { status: "refunded", "gatewayResponse.refundId": refund.id } },
        options
      );
      // Without returnDocument we get the order as it was before the refund.
      const oldOrder = await orders.findOneAndUpdate(
        { _id: orderId, paymentStatus: "paid" },
        {
          $set: { status: "refunded", paymentStatus: "refunded", updatedAt },
          $push: { history: { status: "refunded", date: updatedAt } },
        },
        options
      );
      if (oldOrder?.refundRequest) {
        await orders.updateOne({ _id: orderId }, { $set: { "refundRequest.status": "approved" } }, options);
      }
      // The seller still has the product, so the listing can go live again after a new approval.
      if (oldOrder?.status === "confirmed") {
        await listings.updateOne(
          { _id: oldOrder.listingId, status: "sold" },
          { $set: { status: "pending", updatedAt } },
          options
        );
      }
    })
  );
}

// Every payment with its buyer and seller, and the money totals of the whole platform.
export async function findAllPayments({ search, status, page }: PaymentQuery) {
  const filter: Filter<Payment> = {};
  if (status) filter.status = status;
  if (search) {
    const isOrderId = /^[0-9a-f]{24}$/i.test(search);
    if (isOrderId) filter.orderId = new ObjectId(search);
    else filter.transactionId = contains(search);
  }
  const person = [{ $project: { name: 1 } }];

  const [items, total, totals] = await Promise.all([
    payments
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: (page - 1) * PAGE_SIZE },
        { $limit: PAGE_SIZE },
        { $unset: "gatewayResponse" },
        { $lookup: { from: "orders", localField: "orderId", foreignField: "_id", as: "order" } },
        { $set: { order: { $first: "$order" } } },
        { $lookup: { from: "users", localField: "order.buyerId", foreignField: "_id", pipeline: person, as: "buyer" } },
        { $lookup: { from: "users", localField: "order.sellerId", foreignField: "_id", pipeline: person, as: "seller" } },
        { $set: { buyer: { $first: "$buyer" }, seller: { $first: "$seller" } } },
        { $unset: "order" },
      ])
      .toArray(),
    payments.countDocuments(filter),
    payments.aggregate([{ $group: { _id: "$status", amount: { $sum: "$amount" } } }]).toArray(),
  ]);

  const getTotal = (name: string) => totals.find((item) => item._id === name)?.amount ?? 0;
  return {
    items,
    totals: { revenue: getTotal("paid"), refunded: getTotal("refunded") },
    pagination: { page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
  };
}
