import { z } from "zod";

export const refundRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Reason must be at least 10 characters")
    .max(500, "Reason is too long"),
});

const dateSchema = z.iso.date("Choose a valid date").optional();

// The options in the URL of the admin list, like ?search=karim&status=shipped&from=2026-12-01
export const orderQuerySchema = z.object({
  search: z.string("Send this option only once").trim().max(100, "Search text is too long").optional(),
  status: z
    .enum(["pending", "confirmed", "shipped", "delivered", "cancelled", "refunded"], "Unknown order status")
    .optional(),
  paymentStatus: z.enum(["unpaid", "paid", "failed", "refunded"], "Unknown payment status").optional(),
  refund: z.enum(["requested"], "Unknown refund option").optional(),
  from: dateSchema,
  to: dateSchema,
  page: z.coerce.number("Page must be a number").int().min(1).max(10000).default(1),
});

export type OrderQuery = z.infer<typeof orderQuerySchema>;

export const saleStatusSchema = z.object({
  status: z.enum(["shipped", "delivered"], "Choose shipped or delivered"),
});
