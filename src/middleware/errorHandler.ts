import type { NextFunction, Request, Response } from "express";

// Runs when no route matched the URL.
export function notFound(req: Request, res: Response) {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
}

// Runs when a route throws an error. Express needs all four parameters here.
export function errorHandler(error: Error, req: Request, res: Response, next: NextFunction) {
  console.error(error);
  res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
}
