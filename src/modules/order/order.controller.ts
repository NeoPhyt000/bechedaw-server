import type { Request, Response } from "express";
import { toObjectId } from "../../lib/toObjectId.js";
import * as orderService from "./order.service.js";

// "req.user!" is safe in this file: verifyToken always runs before these functions.

export async function getMyOrder(req: Request, res: Response) {
  const order = await orderService.findBuyerOrder(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, data: order });
}
