import { Router } from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import * as notification from "./notification.controller.js";

const router = Router();

// Everyone who is logged in sees only their own notifications.
router.get("/mine", verifyToken, notification.getMyNotifications);
router.patch("/mine/read", verifyToken, notification.markAllAsRead);

export default router;
