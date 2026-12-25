import type { Request, Response } from "express";
import * as followupService from "../services/followupService.js";
import { param } from "../middleware/errors.js";

export async function create(req: Request, res: Response) {
  const followup = await followupService.createFollowup(param(req, "id"), req.body);
  res.status(201).json(followup);
}

export async function list(req: Request, res: Response) {
  const followups = await followupService.listFollowupsForCustomer(param(req, "id"));
  res.json(followups);
}
