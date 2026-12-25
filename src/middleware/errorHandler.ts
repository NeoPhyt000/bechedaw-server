import type { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { AppError } from "../lib/AppError.js";

// Runs when no route matched the URL.
export function notFound(req: Request, res: Response) {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
}

// Runs when a route throws an error. Express needs all four parameters here.
export function errorHandler(error: Error, req: Request, res: Response, next: NextFunction) {
  if (error instanceof AppError) {
    res.status(error.status).json({ success: false, message: error.message });
    return;
  }
  // express.json() throws a SyntaxError when the request body is broken.
  if (error instanceof SyntaxError && "body" in error) {
    res.status(400).json({ success: false, message: "The request data is not valid JSON." });
    return;
  }

  // Multer throws this when an uploaded file breaks our limits.
  if (error instanceof MulterError) {
    const isTooBig = error.code === "LIMIT_FILE_SIZE";
    const message = isTooBig ? "The image must be smaller than 4 MB." : "Upload one image at a time.";
    res.status(400).json({ success: false, message });
    return;
  }

  // Any other error is a bug, so log it and hide the details from the user.
  console.error(error);
  res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
}
