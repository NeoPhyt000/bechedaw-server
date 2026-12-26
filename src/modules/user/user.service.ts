import { db } from "../../config/db.js";
import type { User } from "./user.types.js";
import type { UpdateProfileInput } from "./user.validation.js";

const users = db.collection<User>("users");

export function findAllUsers() {
  return users.find().sort({ createdAt: -1 }).toArray();
}

export async function updateProfile(user: User, input: UpdateProfileInput) {
  const { businessName, businessDescription, ...personalInfo } = input;
  const changes: Partial<User> = { ...personalInfo, updatedAt: new Date() };

  // Buyers and admins have no business, so these fields are ignored for them.
  if (user.role === "seller") {
    if (businessName !== undefined) changes.businessName = businessName;
    if (businessDescription !== undefined) changes.businessDescription = businessDescription;
  }

  return users.findOneAndUpdate({ _id: user._id }, { $set: changes }, { returnDocument: "after" });
}
