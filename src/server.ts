import app from "./app.js";
import { connectToDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { createCategoryIndexes } from "./modules/category/category.service.js";
import { createListingIndexes } from "./modules/listing/listing.service.js";
import { createSellerIndexes } from "./modules/seller/seller.service.js";

await connectToDatabase();
await createCategoryIndexes();
await createListingIndexes();
await createSellerIndexes();

app.listen(env.port, () => {
  console.log(`Server running at http://localhost:${env.port}`);
});
