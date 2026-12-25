import type { Request, Response } from "express";
import { toObjectId } from "../../lib/toObjectId.js";
import * as categoryService from "./category.service.js";

export async function getActiveCategories(req: Request, res: Response) {
  const categories = await categoryService.findActiveCategories();
  res.json({ success: true, data: categories });
}

export async function getAllCategories(req: Request, res: Response) {
  const categories = await categoryService.findAllCategories();
  res.json({ success: true, data: categories });
}

export async function createCategory(req: Request, res: Response) {
  const category = await categoryService.createCategory(req.body);
  res.status(201).json({ success: true, message: "Category created.", data: category });
}

export async function updateCategory(req: Request, res: Response) {
  const category = await categoryService.updateCategory(toObjectId(req.params.id), req.body);
  res.json({ success: true, message: "Category updated.", data: category });
}

export async function deleteCategory(req: Request, res: Response) {
  await categoryService.deleteCategory(toObjectId(req.params.id));
  res.json({ success: true, message: "Category deleted." });
}
