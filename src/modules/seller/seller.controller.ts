import type { Request, Response } from "express";
import { AppError } from "../../lib/AppError.js";
import { toObjectId } from "../../lib/toObjectId.js";
import * as sellerService from "./seller.service.js";
import { sellerQuerySchema } from "./seller.validation.js";

// "req.user!" is safe in this file: verifyToken always runs before these functions.

function readQuery(req: Request) {
  const result = sellerQuerySchema.safeParse(req.query);
  if (!result.success) throw new AppError(400, result.error.issues[0].message);
  return result.data;
}

export async function applyAsSeller(req: Request, res: Response) {
  const file = req.file!; // checkImage made sure the file exists
  await sellerService.createApplication(req.user!._id, {
    ...req.body,
    document: { type: file.mimetype, buffer: file.buffer },
  });
  res.status(201).json({ success: true, message: "Application sent." });
}

export async function getMyApplication(req: Request, res: Response) {
  const application = await sellerService.findMyApplication(req.user!._id);
  res.json({ success: true, data: application });
}

export async function getApplications(req: Request, res: Response) {
  const applications = await sellerService.findApplications(readQuery(req).status);
  res.json({ success: true, data: applications });
}

export async function getDocument(req: Request, res: Response) {
  const document = await sellerService.findDocument(toObjectId(req.params.id));
  // no-store: browsers must not keep a copy of a private document.
  res.set("Cache-Control", "no-store").type(document.type).send(Buffer.from(document.file.buffer));
}

export async function getSellers(req: Request, res: Response) {
  const sellers = await sellerService.findSellers(readQuery(req));
  res.json({ success: true, data: sellers });
}

export async function reviewSeller(req: Request, res: Response) {
  const { status } = req.body;
  await sellerService.reviewSeller(toObjectId(req.params.userId), status, req.user!._id);
  res.json({ success: true, message: `Seller ${status}.` });
}
