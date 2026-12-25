import { z } from "zod";

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1, "name is required"),
  phone: z.string().trim().min(5, "phone is required"),
  area: z.string().trim().min(1, "area is required"),
  creditLimit: z.number().min(0, "creditLimit must be >= 0"),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
