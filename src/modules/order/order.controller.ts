import type { Request, Response } from "express";
import { AppError } from "../../lib/AppError.js";
import { toObjectId } from "../../lib/toObjectId.js";
import * as orderService from "./order.service.js";
import { orderQuerySchema } from "./order.validation.js";

// "req.user!" is safe in this file: verifyToken always runs before these functions.

// ---------- Buyer ----------

export async function getMyOrders(req: Request, res: Response) {
  const orders = await orderService.findBuyerOrders(req.user!._id);
  res.json({ success: true, data: orders });
}

export async function getMyOrder(req: Request, res: Response) {
  const order = await orderService.findBuyerOrder(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, data: order });
}

export async function getOrdersPaidTogether(req: Request, res: Response) {
  const orders = await orderService.findOrdersPaidTogether(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, data: orders });
}

export async function markReceived(req: Request, res: Response) {
  const order = await orderService.markReceived(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, message: "Order delivered.", data: order });
}

export async function cancelOrder(req: Request, res: Response) {
  const order = await orderService.cancelOrder(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, message: "Order cancelled.", data: order });
}

export async function requestRefund(req: Request, res: Response) {
  await orderService.requestRefund(toObjectId(req.params.id), req.user!._id, req.body.reason);
  res.json({ success: true, message: "Refund request sent." });
}

// ---------- Seller ----------

export async function getMySales(req: Request, res: Response) {
  const orders = await orderService.findSellerSales(req.user!._id);
  res.json({ success: true, data: orders });
}

export async function updateSaleStatus(req: Request, res: Response) {
  const order = await orderService.updateSaleStatus(toObjectId(req.params.id), req.user!._id, req.body.status);
  res.json({ success: true, message: `Order ${order.status}.`, data: order });
}

// ---------- Admin ----------

export async function getAllOrders(req: Request, res: Response) {
  const query = orderQuerySchema.safeParse(req.query);
  if (!query.success) throw new AppError(400, query.error.issues[0].message);

  const result = await orderService.findAllOrders(query.data);
  res.json({ success: true, data: result });
}

export async function getAnyOrder(req: Request, res: Response) {
  const order = await orderService.findAnyOrder(toObjectId(req.params.id));
  res.json({ success: true, data: order });
}

export async function declineRefund(req: Request, res: Response) {
  await orderService.declineRefund(toObjectId(req.params.id));
  res.json({ success: true, message: "Refund request declined." });
}
