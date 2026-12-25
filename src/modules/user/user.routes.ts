import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { getMe, getUsers } from "./user.controller.js";

const router = Router();

router.get("/me", verifyToken, getMe);
router.get("/", verifyToken, requireRole("admin"), getUsers);

export default router;
