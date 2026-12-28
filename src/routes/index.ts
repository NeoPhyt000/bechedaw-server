import { Router } from "express";
import assistantRoutes from "../modules/assistant/assistant.routes.js";
import cartRoutes from "../modules/cart/cart.routes.js";
import categoryRoutes from "../modules/category/category.routes.js";
import listingRoutes from "../modules/listing/listing.routes.js";
import notificationRoutes from "../modules/notification/notification.routes.js";
import orderRoutes from "../modules/order/order.routes.js";
import paymentRoutes from "../modules/payment/payment.routes.js";
import reviewRoutes from "../modules/review/review.routes.js";
import sellerRoutes from "../modules/seller/seller.routes.js";
import statsRoutes from "../modules/stats/stats.routes.js";
import uploadRoutes from "../modules/upload/upload.routes.js";
import userRoutes from "../modules/user/user.routes.js";
import wishlistRoutes from "../modules/wishlist/wishlist.routes.js";

const router = Router();

// Test route: open http://localhost:5000/api/v1/health
router.get("/health", (req, res) => {
  res.json({ success: true, message: "Bechedaw server is running" });
});

router.use("/users", userRoutes);
router.use("/categories", categoryRoutes);
router.use("/listings", listingRoutes);
router.use("/sellers", sellerRoutes);
router.use("/orders", orderRoutes);
router.use("/payments", paymentRoutes);
router.use("/reviews", reviewRoutes);
router.use("/stats", statsRoutes);
router.use("/notifications", notificationRoutes);
router.use("/wishlist", wishlistRoutes);
router.use("/cart", cartRoutes);
router.use("/uploads", uploadRoutes);
router.use("/assistant", assistantRoutes);

export default router;
