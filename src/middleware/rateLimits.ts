import { rateLimit } from "express-rate-limit";

// Visitors upload a profile image before they have an account, so limit how often.
export const visitorUploadLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,
  message: { success: false, message: "Too many uploads. Please try again in 15 minutes." },
});

// Each question uses our Gemini quota, and visitors can ask without an account.
export const assistantLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  limit: 20,
  message: { success: false, message: "You asked a lot of questions. Please try again in 5 minutes." },
});
