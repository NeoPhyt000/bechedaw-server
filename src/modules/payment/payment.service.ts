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
const users = db.collection<User>("users");

const PAGE_SIZE = 20;
const MAX_TOTAL = 999_999; // Stripe cannot take one payment above this, in BDT

function addUp(amounts: number[]) {
  return amounts.reduce((total, amount) => total + amount, 0);
}

export async function createPaymentIndexes() {
  await payments.createIndex({ transactionId: 1 }, { unique: true });
  // One Stripe page can pay for many orders, but only once for each order.
  await payments.createIndex({ "gatewayResponse.sessionId": 1, orderId: 1 }, { unique: true });
  // Before the cart, a Stripe page could have only one order. Remove that old rule if it is still there.
  await payments.dropIndex("gatewayResponse.sessionId_1").catch(() => {});
  // The database itself refuses a second successful payment for the same order.
  await payments.createIndex(
    { orderId: 1 },
    { unique: true, partialFilterExpression: { status: "paid" } }
  );
}

// ---------- Step 1: the buyer goes to the Stripe page ----------

async function findListingsToBuy(listingIds: string[], buyer: User) {
  const ids = listingIds.map((id) => new ObjectId(id));
  const found = await listings.find({ _id: { $in: ids }, status: "approved", deletedAt: null }).toArray();

  if (found.length < ids.length) {
    const isCart = ids.length > 1;
    throw new AppError(
      409,
      isCart
        ? "A product in your cart is no longer available. Please go back to your cart."
        : "This product is no longer available."
    );
  }
  if (found.some((listing) => listing.sellerId.equals(buyer._id))) {
    throw new AppError(403, "You cannot buy your own product.");
  }
  if (addUp(found.map((listing) => listing.price)) > MAX_TOTAL) {
    throw new AppError(400, "One payment cannot be more than 999,999 BDT. Remove a product from your cart.");
  }
  return found;
}

// The buyer may have opened the Stripe page before. Close it, so only the newest one can be paid.
export async function closeOpenPayments(orderId: ObjectId) {
  const oldPayments = await payments.find({ orderId, status: "pending" }).toArray();

  for (const payment of oldPayments) {
    const session = await stripe.checkout.sessions.retrieve(payment.gatewayResponse.sessionId);
    if (session.status === "open") await stripe.checkout.sessions.expire(session.id);

    await confirmPayment(session.id);
    const savedPayment = await payments.findOne({ _id: payment._id });
    if (savedPayment?.status !== "failed") throw new AppError(409, "You have already paid for this order.");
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

// Saves one order for each product and returns the link of one Stripe page for all of them.
export async function startCheckout(buyer: User, input: CheckoutInput) {
  const products = await findListingsToBuy(input.listingIds, buyer);

  const oldOrders = await orders
    .find({ buyerId: buyer._id, listingId: { $in: products.map((listing) => listing._id) }, status: "pending" })
    .toArray();
  for (const oldOrder of oldOrders) await closeOpenPayments(oldOrder._id);

  // The products can have different sellers, so each one gets its own order and its own payment.
  const newPayments: { orderId: ObjectId; transactionId: string; amount: number }[] = [];
  for (const listing of products) {
    const order = await saveOrder(listing, buyer, input);
    newPayments.push({
      orderId: order._id,
      transactionId: `BD-${randomUUID().toUpperCase()}`,
      amount: order.amount,
    });
  }

  const cancelPath = products.length > 1 ? "/checkout" : `/checkout/${products[0]._id}`;
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    allowed_payment_method_types: ["card"],
    adaptive_pricing: { enabled: false }, // always show the price in BDT
    customer_email: buyer.email,
    line_items: products.map((listing, index) => ({
      quantity: 1,
      price_data: {
        currency: "bdt",
        unit_amount: newPayments[index].amount * 100, // Stripe counts in poisha
        product_data: { name: listing.title, images: listing.images.slice(0, 1) },
      },
    })),
    metadata: { transactionIds: newPayments.map((payment) => payment.transactionId).join(",") },
    expires_at: Math.floor(Date.now() / 1000) + 35 * 60, // the Stripe page works for 35 minutes
    success_url: `${env.clientUrl}/api/v1/payments/callback?orderId=${newPayments[0].orderId}&sessionId={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.clientUrl}${cancelPath}`,
  });

  await payments.insertMany(
    newPayments.map((payment) => ({
      _id: new ObjectId(),
      ...payment,
      method: "stripe" as const,
      status: "pending" as const,
      gatewayResponse: { sessionId: session.id, paymentIntentId: null, paymentStatus: session.payment_status },
      createdAt: new Date(),
    }))
  );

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

      await users.updateOne({ _id: order.buyerId }, { $pull: { cart: listing._id.toString() } }, options);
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
    // The amount matters: the same card payment can also have other products.
    { payment_intent: gatewayResponse.paymentIntentId!, amount: payment.amount * 100 },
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
// A payment from the cart has many orders, so one Stripe page can have many of our payments.
export async function confirmPayment(sessionId: string) {
  const allPayments = await payments.find({ "gatewayResponse.sessionId": sessionId }).toArray();
  if (allPayments.length === 0) throw new AppError(404, "Payment not found.");

  const pendingPayments = allPayments.filter((payment) => payment.status === "pending");
  if (pendingPayments.length === 0) return;

  // Never trust the browser: read the real result from Stripe.
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const gatewayResponse = {
    sessionId,
    paymentIntentId: getPaymentIntentId(session),
    paymentStatus: session.payment_status,
  };

  if (session.status === "expired") {
    await payments.updateMany(
      { "gatewayResponse.sessionId": sessionId, status: "pending" },
      { $set: { status: "failed", gatewayResponse } }
    );
    await orders.updateMany(
      { _id: { $in: pendingPayments.map((payment) => payment.orderId) }, status: "pending" },
      { $set: { paymentStatus: "failed", updatedAt: new Date() } }
    );
    return;
  }
  if (session.payment_status !== "paid") return;

  const total = addUp(allPayments.map((payment) => payment.amount));
  if (session.currency !== "bdt" || session.amount_total !== total * 100) {
    throw new AppError(409, "The paid amount does not match the order.");
  }

  // If one product was sold to somebody else first, only the money for that product goes back.
  for (const payment of pendingPayments) {
    const isCompleted = await completeOrder(payment, gatewayResponse);
    if (!isCompleted) await refundUnavailable(payment, gatewayResponse);
  }
}

// All the orders of the newest Stripe page of this order. Without a cart it is only the order itself.
export async function findOrderIdsPaidTogether(orderId: ObjectId) {
  const [payment] = await payments.find({ orderId }).sort({ createdAt: -1 }).limit(1).toArray();
  if (!payment) return [orderId];

  const together = await payments.find({ "gatewayResponse.sessionId": payment.gatewayResponse.sessionId }).toArray();
  return together.map((item) => item.orderId);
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

// Sends the money for this order back to the buyer's card, then updates our database.
export async function refundOrder(orderId: ObjectId) {
  const payment = await payments.findOne({ orderId, status: "paid" });
  if (!payment) throw new AppError(409, "This order has no payment to refund.");

  // With the same idempotencyKey, Stripe never refunds the same payment twice.
  const refund = await stripe.refunds.create(
    // The amount matters: the same card payment can also have other orders.
    { payment_intent: payment.gatewayResponse.paymentIntentId!, amount: payment.amount * 100 },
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
