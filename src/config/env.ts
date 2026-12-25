import "dotenv/config";

// Every environment variable is read here, so the other files never use process.env.
export const env = {
  port: Number(process.env.PORT ?? 5000),
  clientUrl: process.env.CLIENT_URL ?? "http://localhost:3000",
  mongodbUri: process.env.MONGODB_URI ?? "",
  dbName: process.env.DB_NAME ?? "bechedaw",
};
