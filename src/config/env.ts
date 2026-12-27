import "dotenv/config";

// Stops the server with a clear message when a required value is missing.
function required(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is missing. Add it to your .env file.`);
  }
  return value;
}

// Every environment variable is read here, so the other files never use process.env.
export const env = {
  port: Number(process.env.PORT ?? 5000),
  clientUrl: process.env.CLIENT_URL ?? "http://localhost:3000",
  mongodbUri: required("MONGODB_URI"),
  dbName: process.env.DB_NAME ?? "bechedaw",
  authSecret: required("BETTER_AUTH_SECRET"),
  authUrl: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  geminiApiKey: required("GEMINI_API_KEY"),
  imgbbApiKey: required("IMGBB_API_KEY"),
  stripeSecretKey: required("STRIPE_SECRET_KEY"),
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
};
