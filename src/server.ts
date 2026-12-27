import app from "./app.js";
import { connectToDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { createCategoryIndexes } from "./modules/category/category.service.js";
import { createListingIndexes } from "./modules/listing/listing.service.js";
import { createNotificationIndexes } from "./modules/notification/notification.service.js";
import { createOrderIndexes } from "./modules/order/order.service.js";
import { createPaymentIndexes } from "./modules/payment/payment.service.js";
import { createReviewIndexes } from "./modules/review/review.service.js";
import { createSellerIndexes } from "./modules/seller/seller.service.js";
import { createWishlistIndexes } from "./modules/wishlist/wishlist.service.js";

await connectToDatabase();
await createCategoryIndexes();
await createListingIndexes();
await createNotificationIndexes();
await createOrderIndexes();
await createPaymentIndexes();
await createReviewIndexes();
await createSellerIndexes();
await createWishlistIndexes();

app.listen(env.port, () => {
  console.log(`Server running at http://localhost:${env.port}`);
});
