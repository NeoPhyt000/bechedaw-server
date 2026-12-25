import { MongoClient, type Db } from "mongodb";
import { env } from "./env.js";

let db: Db | null = null;

export async function connectToDatabase() {
  if (!env.mongodbUri) {
    console.warn("MONGODB_URI is empty, so the server is running without a database.");
    return;
  }

  const client = new MongoClient(env.mongodbUri);
  await client.connect();
  db = client.db(env.dbName);
  console.log("Connected to MongoDB");
}

export function getDb() {
  if (!db) {
    throw new Error("Database is not connected. Check MONGODB_URI in your .env file.");
  }
  return db;
}
