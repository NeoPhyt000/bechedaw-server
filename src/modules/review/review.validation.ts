import { z } from "zod";

export const createReviewSchema = z.object({
  orderId: z.string().regex(/^[0-9a-f]{24}$/i, "Choose an order first"),
  rating: z.number("Choose a rating").int("Choose a rating").min(1, "Choose a rating").max(5, "Choose a rating"),
  comment: z
    .string()
    .trim()
    .min(10, "Comment must be at least 10 characters")
    .max(500, "Comment is too long"),
});

export const pageSchema = z.coerce.number("Page must be a number").int().min(1).max(10000).default(1);

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
