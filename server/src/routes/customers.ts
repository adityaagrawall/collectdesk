import { Router } from "express";
import * as customerController from "../controllers/customerController.js";
import * as followupController from "../controllers/followupController.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/errors.js";
import { createCustomerSchema, updateCustomerSchema } from "../validators/customer.js";
import { createFollowupSchema } from "../validators/followup.js";

export const customersRouter = Router();

customersRouter.get("/", asyncHandler(customerController.list));
customersRouter.post("/", validateBody(createCustomerSchema), asyncHandler(customerController.create));
customersRouter.get("/:id", asyncHandler(customerController.getOne));
customersRouter.patch("/:id", validateBody(updateCustomerSchema), asyncHandler(customerController.update));
customersRouter.delete("/:id", asyncHandler(customerController.remove));

customersRouter.get("/:id/followups", asyncHandler(followupController.list));
customersRouter.post(
  "/:id/followups",
  validateBody(createFollowupSchema),
  asyncHandler(followupController.create)
);
