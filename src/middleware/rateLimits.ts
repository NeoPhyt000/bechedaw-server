import { rateLimit } from "express-rate-limit";

// Visitors upload a profile image before they have an account, so limit how often.
export const visitorUploadLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,
  message: { success: false, message: "Too many uploads. Please try again in 15 minutes." },
});
