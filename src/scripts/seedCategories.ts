// Adds the starting categories. It is safe to run again: existing ones are not changed.
// Usage: npm run seed-categories
import { ObjectId } from "mongodb";
import { client, db } from "../config/db.js";
import type { Category } from "../modules/category/category.types.js";

function photo(id: string) {
  return `https://images.unsplash.com/photo-${id}?w=800&h=600&fit=crop&fm=jpg&q=75`;
}

const startingCategories = [
  { name: "Electronics", description: "Phones, laptops, headphones and other gadgets", image: photo("1498049794561-7780e7231661") },
  { name: "Furniture", description: "Sofas, tables, beds and storage", image: photo("1555041469-a586c61ea9bc") },
  { name: "Vehicles", description: "Motorcycles, bicycles and parts", image: photo("1558981806-ec527fa84c39") },
  { name: "Books", description: "Textbooks, novels and study guides", image: photo("1512820790803-83ca734da794") },
  { name: "Fashion", description: "Clothes, shoes and accessories", image: photo("1489987707025-afc232f7ea0f") },
  { name: "Home Appliances", description: "Kitchen and household machines", image: photo("1556909114-f6e7ad7d3136") },
];

const categories = db.collection<Category>("categories");
let added = 0;

for (const category of startingCategories) {
  const result = await categories.updateOne(
    { name: category.name },
    { $setOnInsert: { _id: new ObjectId(), ...category, isActive: true, createdAt: new Date() } },
    { upsert: true, collation: { locale: "en", strength: 2 } }
  );
  added += result.upsertedCount;
}

console.log(`${added} categories added.`);
await client.close();
