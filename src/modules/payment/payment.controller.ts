import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { toObjectId } from "../../lib/toObjectId.js";
import * as paymentService from "./payment.service.js";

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

export async function stripeWebhook(req: Request, res: Response) {
  await paymentService.handleWebhook(req.body, String(req.headers["stripe-signature"]));
  res.json({ received: true });
}
