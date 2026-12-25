import type { Request, Response } from "express";
import { getPriorityList } from "../services/priorityService.js";

export async function list(_req: Request, res: Response) {
  const entries = await getPriorityList();
  res.json(entries);
}
