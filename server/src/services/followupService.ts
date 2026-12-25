import { Followup } from "../models/Followup.js";
import { Customer } from "../models/Customer.js";
import { Invoice } from "../models/Invoice.js";
import { promiseStatus } from "./promise.js";
import { AppError } from "../middleware/errors.js";
import type { CreateFollowupInput } from "../validators/followup.js";

export async function createFollowup(customerId: string, input: CreateFollowupInput) {
  const customer = await Customer.findById(customerId);
  if (!customer) throw new AppError(404, "Customer not found");
  return Followup.create({ customerId, ...input });
}

export async function listFollowupsForCustomer(customerId: string) {
  const [followups, invoices] = await Promise.all([
    Followup.find({ customerId }).sort({ createdAt: -1, _id: -1 }).lean(),
    Invoice.find({ customerId }).lean(),
  ]);
  const payments = invoices.flatMap((i) => i.payments);
  return followups.map((f) => ({ ...f, status: promiseStatus(f, payments) }));
}

/** Most recent follow-up per customer, keyed by customerId string. */
export async function latestFollowupByCustomer(customerIds: string[]) {
  const followups = await Followup.find({ customerId: { $in: customerIds } })
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  const map = new Map<string, (typeof followups)[number]>();
  for (const f of followups) {
    const key = f.customerId.toString();
    if (!map.has(key)) map.set(key, f);
  }
  return map;
}
