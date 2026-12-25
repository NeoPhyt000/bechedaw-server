import { MongoClient } from "mongodb";
import { env } from "./env.js";

export const client = new MongoClient(env.mongodbUri);
export const db = client.db(env.dbName);

// BetterAuth adds the unique email index by itself, so two accounts cannot share an email.
export async function connectToDatabase() {
  await client.connect();
  console.log("Connected to MongoDB");
}
