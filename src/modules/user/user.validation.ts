import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60, "Name is too long"),
  email: z.email("Enter a valid email address"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .regex(/[A-Z]/, "Password needs at least one uppercase letter")
    .regex(/[a-z]/, "Password needs at least one lowercase letter"),
  image: z.url({ protocol: /^https?$/, message: "Enter a valid image link" }),
  accountType: z.enum(["buy", "sell"], "Choose Buy or Sell"),
});

export const updateProfileSchema = z.object({
  name: registerSchema.shape.name,
  profileImage: registerSchema.shape.image,
  // Phone and address can be left empty.
  phone: z
    .string()
    .trim()
    .regex(/^((\+?88)?01[3-9]\d{8})?$/, "Enter a valid Bangladeshi phone number"),
  address: z.string().trim().max(200, "Address is too long"),
  // Only sellers send these two.
  businessName: z.string().trim().max(80, "Business name is too long").optional(),
  businessDescription: z.string().trim().max(1000, "Business description is too long").optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const banSchema = z.object({
  isBanned: z.boolean("isBanned must be true or false"),
});

// The options in the URL of the admin list, like ?search=rahim&status=banned&page=2
export const userQuerySchema = z.object({
  search: z.string("Send this option only once").trim().max(100, "Search text is too long").optional(),
  status: z.enum(["active", "banned"], "Unknown account status").optional(),
  page: z.coerce.number("Page must be a number").int().min(1).max(10000).default(1),
});

export type UserQuery = z.infer<typeof userQuerySchema>;
