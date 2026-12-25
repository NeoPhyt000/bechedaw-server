import { ObjectId } from "mongodb";
import { AppError } from "./AppError.js";

// Changes an id from the URL into a MongoDB ObjectId.
export function toObjectId(id: unknown) {
  if (typeof id !== "string" || !/^[0-9a-f]{24}$/i.test(id)) {
    throw new AppError(400, "Invalid id.");
  }
  return new ObjectId(id);
}
