import { db } from "../../config/db.js";
import type { User } from "./user.types.js";

export function findAllUsers() {
  return db.collection<User>("users").find().sort({ createdAt: -1 }).toArray();
}
