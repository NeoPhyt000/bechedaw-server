import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { getMe, getUsers, updateMe } from "./user.controller.js";
import { updateProfileSchema } from "./user.validation.js";

const router = Router();

router.get("/me", verifyToken, getMe);
router.patch("/me", verifyToken, validateBody(updateProfileSchema), updateMe);
router.get("/", verifyToken, requireRole("admin"), getUsers);

export default router;
