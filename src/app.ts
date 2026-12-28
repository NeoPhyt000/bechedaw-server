import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { client } from "./config/db.js";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { stripeWebhook } from "./modules/payment/payment.controller.js";
import routes from "./routes/index.js";

const app = express();

// The Next.js website forwards requests to us, so read the real visitor IP from its header.
app.set("trust proxy", 1);

app.use(helmet());
app.use(cors({ origin: env.clientUrl, credentials: true }));

// If the first connection to MongoDB fails, the driver never tries again by itself, and every request fails.
// connect() repairs that. When the connection is already open, it does nothing.
app.use(async (req, res, next) => {
  await client.connect();
  next();
});

// BetterAuth reads the request body itself, so it must come before express.json().
app.all("/api/auth/{*path}", toNodeHandler(auth));

// Stripe signs the raw body, so this route must also come before express.json().
app.post("/api/v1/payments/webhook", express.raw({ type: "application/json" }), stripeWebhook);

app.use(express.json());
app.use("/api/v1", routes);

// These two must stay last.
app.use(notFound);
app.use(errorHandler);

export default app;
