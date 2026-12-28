import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { jwt } from "better-auth/plugins";
import { ObjectId } from "mongodb";
import { client, db } from "../config/db.js";
import { env } from "../config/env.js";
import { createApplication } from "../modules/seller/seller.service.js";
import type { User } from "../modules/user/user.types.js";
import { registerSchema } from "../modules/user/user.validation.js";

// Google login turns on only after its keys are added to .env.
const googleLogin = env.googleClientId
  ? { google: { clientId: env.googleClientId, clientSecret: env.googleClientSecret } }
  : {};

export const auth = betterAuth({
  appName: "Bechedaw",
  baseURL: env.authUrl,
  secret: env.authSecret,
  trustedOrigins: [env.clientUrl],
  database: mongodbAdapter(db, { client }),

  emailAndPassword: { enabled: true, minPasswordLength: 6 },
  socialProviders: googleLogin,

  user: {
    modelName: "users",
    fields: { image: "profileImage" },
    // input: false means a visitor can never set the field from the browser.
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "user" },
      sellerStatus: { type: "string", input: false, required: false },
      isBanned: { type: "boolean", input: false, defaultValue: false },
      wishlist: { type: "string[]", input: false, defaultValue: [] },
      cart: { type: "string[]", input: false, defaultValue: [] },
      phone: { type: "string", input: false, required: false },
      address: { type: "string", input: false, required: false },
      businessName: { type: "string", input: false, required: false },
      businessDescription: { type: "string", input: false, required: false },
    },
  },
  // BetterAuth limits requests on the live website, which protects the login from password guessing.
  // Our Next.js server asks for these two on every page, for all visitors together, so they have no limit.
  rateLimit: { customRules: { "/get-session": false, "/token": false } },

  session: { modelName: "sessions" },
  account: { modelName: "accounts" },
  verification: { modelName: "verifications" },

  hooks: {
    // Check the register form again on the server, because the browser can be bypassed.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") return;

      const result = registerSchema.safeParse(ctx.body);
      if (!result.success) {
        throw new APIError("BAD_REQUEST", { message: result.error.issues[0].message });
      }
    }),
  },

  databaseHooks: {
    user: {
      create: {
        // "I want to Sell" makes a seller who still needs admin approval.
        before: async (user, ctx) => {
          const wantsToSell = ctx?.path === "/sign-up/email" && ctx.body?.accountType === "sell";
          if (!wantsToSell) return;

          return { data: { ...user, role: "seller", sellerStatus: "pending" } };
        },
        // Every new seller also gets an application, so the admin sees them in one list.
        after: async (user) => {
          if (user.role !== "seller") return;
          await createApplication(new ObjectId(user.id), { businessName: "", businessDescription: "" });
        },
      },
    },
    session: {
      create: {
        // Banned users cannot log in.
        before: async (session, ctx) => {
          const user = await db.collection<User>("users").findOne({ _id: new ObjectId(session.userId) });
          if (user?.isBanned) {
            // After a Google login the browser is on our API address, so send it back to the login page.
            if (ctx?.path?.startsWith("/callback")) throw ctx.redirect(`${env.clientUrl}/login?error=banned`);
            throw new APIError("FORBIDDEN", { message: "Your account has been banned." });
          }
        },
      },
    },
  },

  plugins: [
    jwt({
      jwt: {
        issuer: env.authUrl,
        audience: env.authUrl,
        expirationTime: "15m",
        // Only the user id goes in the token (as "sub"). The role is read from the database.
        definePayload: () => ({}),
      },
    }),
  ],
});
