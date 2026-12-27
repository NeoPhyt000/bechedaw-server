import type { Request, Response } from "express";
import * as statsService from "./stats.service.js";

// "req.user!" is safe in this file: verifyToken always runs before these functions.

export async function getBuyerStats(req: Request, res: Response) {
  const stats = await statsService.getBuyerStats(req.user!);
  res.json({ success: true, data: stats });
}

export async function getSellerStats(req: Request, res: Response) {
  const stats = await statsService.getSellerStats(req.user!._id);
  res.json({ success: true, data: stats });
}

export async function getAdminStats(req: Request, res: Response) {
  const stats = await statsService.getAdminStats();
  res.json({ success: true, data: stats });
}
