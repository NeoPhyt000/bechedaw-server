// Turns a registered account into an admin.
// Usage: npm run make-admin -- someone@example.com
import { client, db } from "../config/db.js";

const email = process.argv[2]?.toLowerCase();

if (!email) {
  console.log("Usage: npm run make-admin -- someone@example.com");
} else {
  const result = await db
    .collection("users")
    .updateOne({ email }, { $set: { role: "admin", sellerStatus: null, updatedAt: new Date() } });

  console.log(result.matchedCount ? `${email} is now an admin.` : "No account found. Register it first.");
}

await client.close();
