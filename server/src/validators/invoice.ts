import { z } from "zod";

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid id");

export const createInvoiceSchema = z.object({
  customerId: objectIdString,
  number: z.string().trim().min(1, "number is required"),
  amount: z.number().int("amount must be an integer (paise)").positive("amount must be > 0"),
  dueDate: z.coerce.date(),
  allowOverLimit: z.boolean().optional(),
});

export const createPaymentSchema = z.object({
  amount: z.number().int("amount must be an integer (paise)").positive("amount must be > 0"),
  paidAt: z.coerce.date().optional(),
  mode: z.enum(["cash", "upi", "bank", "cheque"]).optional(),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
