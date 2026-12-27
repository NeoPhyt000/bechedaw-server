import type { Request, Response } from "express";
import * as notificationService from "./notification.service.js";

// "req.user!" is safe in this file: verifyToken always runs before these functions.

export async function getMyNotifications(req: Request, res: Response) {
  const result = await notificationService.findMyNotifications(req.user!._id);
  res.json({ success: true, data: result });
}

export async function markAllAsRead(req: Request, res: Response) {
  await notificationService.markAllAsRead(req.user!._id);
  res.json({ success: true, message: "Notifications marked as read." });
}
