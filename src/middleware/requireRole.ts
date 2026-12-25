import type { NextFunction, Request, Response } from "express";
import type { Role } from "../modules/user/user.types.js";

// Use after verifyToken. Example: router.get("/", verifyToken, requireRole("admin"), getUsers)
export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      res.status(403).json({ success: false, message: "You are not allowed to do this." });
      return;
    }
    next();
  };
}

// Use after verifyToken. Blocks buyers, and sellers the admin has not approved.
export function requireApprovedSeller(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "seller" || req.user.sellerStatus !== "approved") {
    res.status(403).json({ success: false, message: "Your seller account is not approved." });
    return;
  }
  next();
}
