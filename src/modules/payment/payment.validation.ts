import { z } from "zod";

// There is no price here on purpose: the server reads it from the database.
export const checkoutSchema = z.object({
  listingId: z.string().regex(/^[0-9a-f]{24}$/i, "Choose a product first"),
  shippingAddress: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(60, "Name is too long"),
    phone: z
      .string()
      .trim()
      .regex(/^(\+?88)?01[3-9]\d{8}$/, "Enter a valid Bangladeshi phone number"),
    address: z
      .string()
      .trim()
      .min(10, "Write your full address (at least 10 characters)")
      .max(200, "Address is too long"),
  }),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
