import type { Request, Response } from "express";
import { uploadToImgbb } from "../../lib/imgbb.js";

export async function uploadImage(req: Request, res: Response) {
  const url = await uploadToImgbb(req.file!.buffer); // checkImage made sure the file exists
  res.status(201).json({ success: true, message: "Image uploaded.", data: { url } });
}
