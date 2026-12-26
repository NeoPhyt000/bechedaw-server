import type { Request, Response } from "express";
import { findAllUsers, updateProfile } from "./user.service.js";

export function getMe(req: Request, res: Response) {
  res.json({ success: true, data: req.user });
}

export async function updateMe(req: Request, res: Response) {
  const user = await updateProfile(req.user!, req.body); // verifyToken made sure there is a user
  res.json({ success: true, message: "Profile updated.", data: user });
}

export async function getUsers(req: Request, res: Response) {
  const users = await findAllUsers();
  res.json({ success: true, data: users });
}
