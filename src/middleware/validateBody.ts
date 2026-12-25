import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { AppError } from "../lib/AppError.js";

// Checks req.body with a Zod schema. Fields that are not in the schema are removed.
export function validateBody(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      throw new AppError(400, result.error.issues[0].message);
    }
    req.body = result.data;
    next();
  };
}
