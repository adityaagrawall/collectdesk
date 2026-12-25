import { Router } from "express";
import * as invoiceController from "../controllers/invoiceController.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/errors.js";
import { createInvoiceSchema, createPaymentSchema } from "../validators/invoice.js";

export const invoicesRouter = Router();

invoicesRouter.get("/", asyncHandler(invoiceController.list));
invoicesRouter.post("/", validateBody(createInvoiceSchema), asyncHandler(invoiceController.create));
invoicesRouter.get("/:id", asyncHandler(invoiceController.getOne));
invoicesRouter.delete("/:id", asyncHandler(invoiceController.remove));
invoicesRouter.post(
  "/:id/payments",
  validateBody(createPaymentSchema),
  asyncHandler(invoiceController.addPayment)
);
