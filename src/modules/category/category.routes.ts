import { Router } from "express";
import { requireRole } from "../../middleware/requireRole.js";
import { validateBody } from "../../middleware/validateBody.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  createCategory,
  deleteCategory,
  getActiveCategories,
  getAllCategories,
  updateCategory,
} from "./category.controller.js";
import { createCategorySchema, updateCategorySchema } from "./category.validation.js";

const router = Router();

// Everyone can see active categories.
router.get("/", getActiveCategories);

// Every route below this line is only for the admin.
router.use(verifyToken, requireRole("admin"));

router.get("/all", getAllCategories);
router.post("/", validateBody(createCategorySchema), createCategory);
router.patch("/:id", validateBody(updateCategorySchema), updateCategory);
router.delete("/:id", deleteCategory);

export default router;
