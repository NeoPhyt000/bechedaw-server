import type { Request, Response } from "express";
import * as assistantService from "./assistant.service.js";

export async function chat(req: Request, res: Response) {
  const answer = await assistantService.answerQuestion(req.body);
  res.json({ success: true, data: answer });
}
