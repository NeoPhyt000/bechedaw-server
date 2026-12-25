import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { AppError } from "../lib/AppError.js";

const MAX_SIZE = 4 * 1024 * 1024; // 4 MB

// Keeps the file in memory only, because it is sent straight to imgbb.
export const readImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE, files: 1 },
}).single("image");

// The first bytes of a file show its real type. A file name can lie, these cannot.
function isImage(file: Buffer) {
  const start = file.toString("latin1", 0, 12);
  const isJpg = start.startsWith("\xFF\xD8\xFF");
  const isPng = start.startsWith("\x89PNG");
  const isWebp = start.startsWith("RIFF") && start.endsWith("WEBP");
  return isJpg || isPng || isWebp;
}

// Use after readImage.
export function checkImage(req: Request, res: Response, next: NextFunction) {
  if (!req.file) throw new AppError(400, "Choose an image to upload.");
  if (!isImage(req.file.buffer)) throw new AppError(400, "Only JPG, PNG and WEBP images are allowed.");
  next();
}
