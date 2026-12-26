import type { Request, Response } from "express";
import { toObjectId } from "../../lib/toObjectId.js";
import * as orderService from "./order.service.js";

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

export async function markReceived(req: Request, res: Response) {
  const order = await orderService.markReceived(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, message: "Order delivered.", data: order });
}

export async function cancelOrder(req: Request, res: Response) {
  const order = await orderService.cancelOrder(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, message: "Order cancelled.", data: order });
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
