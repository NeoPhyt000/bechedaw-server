import { z } from "zod";

export const createCategorySchema = z.object({
  name: z.string("Name is required").trim().min(2, "Name must be at least 2 characters").max(40, "Name is too long"),
  description: z
    .string("Description is required")
    .trim()
    .min(5, "Description must be at least 5 characters")
    .max(200, "Description is too long"),
  image: z.url({ protocol: /^https?$/, message: "Enter a valid image link" }),
  isActive: z.boolean("isActive must be true or false").optional(),
});

// When updating, the admin can send only the fields that changed.
export const updateCategorySchema = createCategorySchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Send at least one field to update.");

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
