import type { ObjectId } from "mongodb";

// One document in the "categories" collection.
export type Category = {
  _id: ObjectId;
  name: string;
  description: string;
  image: string;
  isActive: boolean;
  createdAt: Date;
};
