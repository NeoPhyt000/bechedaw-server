import { z } from "zod";

export const applicationSchema = z.object({
  businessName: z
    .string("Business name is required")
    .trim()
    .min(2, "Business name must be at least 2 characters")
    .max(80, "Business name is too long"),
  businessDescription: z
    .string("Business description is required")
    .trim()
    .min(20, "Business description must be at least 20 characters")
    .max(1000, "Business description is too long"),
});

export const reviewSellerSchema = z.object({
  status: z.enum(["approved", "rejected"], "Status must be approved or rejected"),
});

// The options in the URL of the admin lists, like ?status=pending&search=rahim
export const sellerQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"], "Unknown seller status").optional(),
  search: z.string("Send this option only once").trim().max(100, "Search text is too long").optional(),
});

export type ApplicationInput = z.infer<typeof applicationSchema>;
export type SellerQuery = z.infer<typeof sellerQuerySchema>;
