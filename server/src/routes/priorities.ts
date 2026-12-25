import { Router } from "express";
import * as priorityController from "../controllers/priorityController.js";
import { asyncHandler } from "../middleware/errors.js";

export const prioritiesRouter = Router();

prioritiesRouter.get("/", asyncHandler(priorityController.list));
