import { z } from "zod";
import { MAX_CART_ITEMS } from "../cart/cart.service.js";

// There is no price here on purpose: the server reads it from the database.
export const checkoutSchema = z.object({
  // One product from "Buy Now", or all the products in the cart.
  listingIds: z
    .array(z.string().regex(/^[0-9a-f]{24}$/i, "Choose a product first"), "Choose a product first")
    .min(1, "Choose a product first")
    .max(MAX_CART_ITEMS, `You can buy up to ${MAX_CART_ITEMS} products at once`)
    .refine((ids) => new Set(ids).size === ids.length, "Choose each product only once"),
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

// The options in the URL of the admin list, like ?search=BD-3F2A&status=paid&page=2
export const paymentQuerySchema = z.object({
  search: z.string("Send this option only once").trim().max(100, "Search text is too long").optional(),
  status: z.enum(["pending", "paid", "failed", "refunded"], "Unknown payment status").optional(),
  page: z.coerce.number("Page must be a number").int().min(1).max(10000).default(1),
});

export type PaymentQuery = z.infer<typeof paymentQuerySchema>;
