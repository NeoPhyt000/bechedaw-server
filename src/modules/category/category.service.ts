import { MongoServerError, ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import type { Category } from "./category.types.js";
import type { CreateCategoryInput, UpdateCategoryInput } from "./category.validation.js";

const categories = db.collection<Category>("categories");

// strength 2 ignores upper and lower case, so "Books" and "books" count as the same name.
export async function createCategoryIndexes() {
  await categories.createIndex({ name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });
}

// MongoDB uses error code 11000 when a unique value already exists.
function checkDuplicateName(error: unknown): never {
  if (error instanceof MongoServerError && error.code === 11000) {
    throw new AppError(409, "A category with this name already exists.");
  }
  throw error;
}

export function findActiveCategories() {
  return categories.find({ isActive: true }).sort({ name: 1 }).toArray();
}

export function findAllCategories() {
  return categories.find().sort({ name: 1 }).toArray();
}

export async function createCategory(input: CreateCategoryInput) {
  const category: Category = {
    _id: new ObjectId(),
    name: input.name,
    description: input.description,
    image: input.image,
    isActive: input.isActive ?? true,
    createdAt: new Date(),
  };

  await categories.insertOne(category).catch(checkDuplicateName);
  return category;
}

export async function updateCategory(id: ObjectId, input: UpdateCategoryInput) {
  const category = await categories
    .findOneAndUpdate({ _id: id }, { $set: input }, { returnDocument: "after" })
    .catch(checkDuplicateName);

  if (!category) throw new AppError(404, "Category not found.");
  return category;
}

export async function deleteCategory(id: ObjectId) {
  const listing = await db.collection("listings").findOne({ categoryId: id, deletedAt: null });
  if (listing) {
    throw new AppError(409, "This category has listings, so it cannot be deleted. Turn it off instead.");
  }

  const result = await categories.deleteOne({ _id: id });
  if (result.deletedCount === 0) throw new AppError(404, "Category not found.");
}
