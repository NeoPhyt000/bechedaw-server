import type { NextFunction, Request, Response } from "express";
import { createLocalJWKSet, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import { db } from "../config/db.js";
import { env } from "../config/env.js";
import { auth } from "../lib/auth.js";
import type { User } from "../modules/user/user.types.js";

// Tells TypeScript that a request can have "user". verifyToken sets it below.
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

// Returns the user id from a valid token, or null for a fake or expired token.
async function getUserId(token: string) {
  const publicKeys = createLocalJWKSet(await auth.api.getJwks());

  try {
    const { payload } = await jwtVerify(token, publicKeys, {
      issuer: env.authUrl,
      audience: env.authUrl,
    });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

// Allows the request only when it has a valid "Authorization: Bearer <token>" header.
export async function verifyToken(req: Request, res: Response, next: NextFunction) {
  const [type, token] = (req.headers.authorization ?? "").split(" ");
  const userId = type === "Bearer" && token ? await getUserId(token) : null;

  if (!userId) {
    res.status(401).json({ success: false, message: "Please log in first." });
    return;
  }

  // Read the user again, so a ban or role change works immediately.
  const user = await db.collection<User>("users").findOne({ _id: new ObjectId(userId) });

  if (!user) {
    res.status(401).json({ success: false, message: "Please log in first." });
    return;
  }
  if (user.isBanned) {
    res.status(403).json({ success: false, message: "Your account has been banned." });
    return;
  }

  req.user = user;
  next();
}
