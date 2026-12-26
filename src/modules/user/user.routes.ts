import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { banUser, getMe, getUser, getUsers, promoteUser, updateMe } from "./user.controller.js";
import { banSchema, updateProfileSchema } from "./user.validation.js";

const router = Router();

const adminOnly = [verifyToken, requireRole("admin")];

router.get("/me", verifyToken, getMe);
router.patch("/me", verifyToken, validateBody(updateProfileSchema), updateMe);

// Admin. "/:id" stays below "/me", or it would also match "/me".
router.get("/", adminOnly, getUsers);
router.get("/:id", adminOnly, getUser);
router.patch("/:id/ban", adminOnly, validateBody(banSchema), banUser);
router.patch("/:id/promote", adminOnly, promoteUser);

export default router;
