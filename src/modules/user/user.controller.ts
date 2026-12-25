import type { Request, Response } from "express";
import { findAllUsers } from "./user.service.js";

export function getMe(req: Request, res: Response) {
  res.json({ success: true, data: req.user });
}

export async function getUsers(req: Request, res: Response) {
  const users = await findAllUsers();
  res.json({ success: true, data: users });
}
