import { z } from "zod";

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid id");

export const createFollowupSchema = z.object({
  note: z.string().trim().min(1, "note is required"),
  promisedDate: z.coerce.date(),
  promisedAmount: z.number().int("promisedAmount must be an integer (paise)").positive().optional(),
});

export const customerIdParamSchema = z.object({
  id: objectIdString,
});

export type CreateFollowupInput = z.infer<typeof createFollowupSchema>;
