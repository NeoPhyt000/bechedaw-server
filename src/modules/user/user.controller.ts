import type { Request, Response } from "express";
import { AppError } from "../../lib/AppError.js";
import { toObjectId } from "../../lib/toObjectId.js";
import { promoteToSeller } from "../seller/seller.service.js";
import { findBuyers, findUserDetails, setBan, updateProfile } from "./user.service.js";
import { userQuerySchema } from "./user.validation.js";

export function getMe(req: Request, res: Response) {
  res.json({ success: true, data: req.user });
}

export async function updateMe(req: Request, res: Response) {
  const user = await updateProfile(req.user!, req.body); // verifyToken made sure there is a user
  res.json({ success: true, message: "Profile updated.", data: user });
}

// ---------- Admin ----------

export async function getUsers(req: Request, res: Response) {
  const query = userQuerySchema.safeParse(req.query);
  if (!query.success) throw new AppError(400, query.error.issues[0].message);

  const result = await findBuyers(query.data);
  res.json({ success: true, data: result });
}

export async function getUser(req: Request, res: Response) {
  const details = await findUserDetails(toObjectId(req.params.id));
  res.json({ success: true, data: details });
}

export async function banUser(req: Request, res: Response) {
  await setBan(toObjectId(req.params.id), req.body.isBanned);
  res.json({ success: true, message: req.body.isBanned ? "Account banned." : "Account is active again." });
}

export async function promoteUser(req: Request, res: Response) {
  await promoteToSeller(toObjectId(req.params.id), req.user!._id);
  res.json({ success: true, message: "This user is now a seller." });
}
