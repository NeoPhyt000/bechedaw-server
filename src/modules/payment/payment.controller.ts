import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/AppError.js";
import { toObjectId } from "../../lib/toObjectId.js";
import * as paymentService from "./payment.service.js";
import { paymentQuerySchema } from "./payment.validation.js";

// "req.user!" is safe in startCheckout and checkPayment: verifyToken always runs before them.

export async function startCheckout(req: Request, res: Response) {
  const url = await paymentService.startCheckout(req.user!, req.body);
  res.status(201).json({ success: true, data: { url } });
}

// Stripe sends the buyer's browser here after the payment.
export async function paymentCallback(req: Request, res: Response) {
  const orderId = toObjectId(req.query.orderId);

  try {
    await paymentService.confirmPayment(String(req.query.sessionId));
  } catch (error) {
    // The result page shows the order as "not confirmed yet", and the buyer can check again there.
    console.error("Could not confirm the payment:", error);
  }
  res.redirect(`${env.clientUrl}/payment/${orderId}`);
}

export async function checkPayment(req: Request, res: Response) {
  await paymentService.checkOrderPayments(toObjectId(req.params.orderId), req.user!._id);
  res.json({ success: true, message: "Payment checked." });
}

export async function refundOrder(req: Request, res: Response) {
  await paymentService.refundOrder(toObjectId(req.params.orderId));
  res.json({ success: true, message: "Order refunded." });
}

export async function getAllPayments(req: Request, res: Response) {
  const query = paymentQuerySchema.safeParse(req.query);
  if (!query.success) throw new AppError(400, query.error.issues[0].message);

  const result = await paymentService.findAllPayments(query.data);
  res.json({ success: true, data: result });
}

export async function stripeWebhook(req: Request, res: Response) {
  await paymentService.handleWebhook(req.body, String(req.headers["stripe-signature"]));
  res.json({ received: true });
}
