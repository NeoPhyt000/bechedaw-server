import { ObjectId, type Filter, type Sort } from "mongodb";
import { z } from "zod";
import type { Listing } from "./listing.types.js";

// "?minPrice=" arrives as an empty text, so treat it as not sent.
function emptyToUndefined(value: unknown) {
  return value === "" ? undefined : value;
}

const text = z.preprocess(emptyToUndefined, z.string("Send this option only once").trim().max(100, "Search text is too long").optional());
const price = z.preprocess(emptyToUndefined, z.coerce.number("Price must be a number").min(0, "Price cannot be negative").optional());

export const searchSchema = z
  .object({
    search: text,
    location: text,
    category: z.preprocess(emptyToUndefined, z.string().regex(/^[0-9a-f]{24}$/i, "Unknown category").optional()),
    condition: z.preprocess(
      emptyToUndefined,
      z.enum(["new", "like-new", "used", "refurbished"], "Unknown condition").optional()
    ),
    minPrice: price,
    maxPrice: price,
    sort: z.preprocess(
      emptyToUndefined,
      z.enum(["newest", "price-low", "price-high", "popular"], "Unknown sort option").default("newest")
    ),
    page: z.preprocess(emptyToUndefined, z.coerce.number("Page must be a number").int("Page must be a whole number").min(1, "Page starts at 1").max(1000, "Page is too high").default(1)),
    limit: z.preprocess(emptyToUndefined, z.coerce.number("Limit must be a number").int("Limit must be a whole number").min(1, "Limit must be at least 1").max(48, "Limit cannot be more than 48").default(12)),
  })
  .refine(
    (query) => query.minPrice === undefined || query.maxPrice === undefined || query.minPrice <= query.maxPrice,
    "Minimum price cannot be more than maximum price"
  );

export type SearchQuery = z.infer<typeof searchSchema>;

// _id at the end keeps the order fixed when two listings have the same value.
export const sortOptions: Record<SearchQuery["sort"], Sort> = {
  newest: { createdAt: -1, _id: -1 },
  "price-low": { price: 1, _id: -1 },
  "price-high": { price: -1, _id: -1 },
  popular: { views: -1, _id: -1 },
};

// Matches text anywhere, ignoring upper and lower case.
// Characters like "(" have a special meaning in a regex, so they are escaped first.
function contains(value: string) {
  return { $regex: value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
}

// Turns the search options into one MongoDB filter.
export function buildSearchFilter(query: SearchQuery) {
  const filter: Filter<Listing> = { deletedAt: null };

  if (query.search) {
    // Every word must be in the title or the description, in any order.
    const words = query.search.split(/\s+/);
    filter.$and = words.map((word) => ({
      $or: [{ title: contains(word) }, { description: contains(word) }],
    }));
  }
  if (query.location) filter.location = contains(query.location);
  if (query.category) filter.categoryId = new ObjectId(query.category);
  if (query.condition) filter.condition = query.condition;

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {
      ...(query.minPrice !== undefined && { $gte: query.minPrice }),
      ...(query.maxPrice !== undefined && { $lte: query.maxPrice }),
    };
  }

  return filter;
}
