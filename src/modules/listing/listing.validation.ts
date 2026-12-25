import { z } from "zod";

export const createListingSchema = z.object({
  title: z.string("Title is required").trim().min(5, "Title must be at least 5 characters").max(100, "Title is too long"),
  description: z
    .string("Description is required")
    .trim()
    .min(20, "Description must be at least 20 characters")
    .max(3000, "Description is too long"),
  // Stripe cannot take one payment above 999,999 BDT, and it also has a small minimum.
  price: z
    .number("Price must be a number")
    .int("Price must be a whole number")
    .min(100, "Price must be at least 100 BDT")
    .max(999_999, "Price cannot be more than 999,999 BDT"),
  categoryId: z.string("Choose a category").regex(/^[0-9a-f]{24}$/i, "Choose a valid category"),
  condition: z.enum(["new", "like-new", "used", "refurbished"], "Choose a valid condition"),
  location: z.string("Location is required").trim().min(2, "Enter a location").max(60, "Location is too long"),
  // Only images uploaded through our own upload API are allowed.
  images: z
    .array(z.string().regex(/^https:\/\/i\.ibb\.co\/[\w./-]+$/, "Upload the images again"), "Add at least one image")
    .min(1, "Add at least one image")
    .max(5, "You can add up to 5 images"),
});

// When editing, the seller can send only the fields that changed.
export const updateListingSchema = createListingSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Send at least one field to update.");

export const reviewListingSchema = z.object({
  status: z.enum(["approved", "rejected"], "Status must be approved or rejected"),
});

export const featureListingSchema = z.object({
  isFeatured: z.boolean("isFeatured must be true or false"),
});

export const listingStatusSchema = z
  .enum(["pending", "approved", "rejected", "sold"], "Unknown listing status")
  .optional();

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
