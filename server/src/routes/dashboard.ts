import { Router } from "express";
import { getDashboard } from "../services/dashboardService.js";
import { asyncHandler } from "../middleware/errors.js";

export const dashboardRouter = Router();

dashboardRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json(await getDashboard());
  })
);
