import { Invoice } from "../models/Invoice.js";
import { Customer } from "../models/Customer.js";
import { ageFactor, daysOverdueOf, MS_PER_DAY } from "./ranking.js";
import { latestFollowupByCustomer } from "./followupService.js";
import { promiseStatus, type PromiseStatus } from "./promise.js";
import { formatRupees } from "./money.js";

export interface PriorityEntry {
  customerId: string;
  customerName: string;
  phone: string;
  area: string;
  score: number;
  level: "high" | "medium" | "low";
  /** true while an unexpired promise means there is no need to call yet */
  waiting: boolean;
  overdueBalance: number;
  /** overdue balance after weighting by age, before any promise penalty */
  ageWeighted: number;
  maxDaysOverdue: number;
  invoiceCount: number;
  missedPromise: boolean;
  promiseStatus: PromiseStatus | null;
  promisedDate: Date | null;
  lastContact: Date | null;
  reason: string;
}

export async function getPriorityList(): Promise<PriorityEntry[]> {
  // an invoice is overdue only once a full day has passed since its due date
  const overdueInvoices = await Invoice.find({
    balance: { $gt: 0 },
    dueDate: { $lte: new Date(Date.now() - MS_PER_DAY) },
  }).lean();
  if (overdueInvoices.length === 0) return [];

  const customerIds = [...new Set(overdueInvoices.map((i) => i.customerId.toString()))];
  const [customers, latestFollowups, allInvoices] = await Promise.all([
    Customer.find({ _id: { $in: customerIds } }).lean(),
    latestFollowupByCustomer(customerIds),
    Invoice.find({ customerId: { $in: customerIds } }).lean(),
  ]);

  const entries = customers.map((customer): PriorityEntry => {
    const id = customer._id.toString();
    const overdue = overdueInvoices.filter((i) => i.customerId.toString() === id);
    const payments = allInvoices.filter((i) => i.customerId.toString() === id).flatMap((i) => i.payments);
    const followup = latestFollowups.get(id);
    const status = followup ? promiseStatus(followup, payments) : null;

    const overdueBalance = overdue.reduce((sum, i) => sum + i.balance, 0);
    const ageWeighted = overdue.reduce((sum, i) => sum + i.balance * ageFactor(daysOverdueOf(i.dueDate)), 0);
    const maxDaysOverdue = Math.max(...overdue.map((i) => daysOverdueOf(i.dueDate)));
    const missedPromise = status === "broken";

    const reason = [
      `${formatRupees(overdueBalance)} overdue on ${overdue.length} invoice(s)`,
      `oldest ${maxDaysOverdue} day(s)`,
    ];
    if (followup && status === "broken") reason.push(`broke a promise for ${day(followup.promisedDate)}`);
    if (followup && status === "pending") reason.push(`promised to pay by ${day(followup.promisedDate)}`);

    return {
      customerId: id,
      customerName: customer.name,
      phone: customer.phone,
      area: customer.area,
      score: Math.round(ageWeighted * (missedPromise ? 1.25 : 1)),
      level: missedPromise || maxDaysOverdue > 60 ? "high" : maxDaysOverdue > 30 ? "medium" : "low",
      waiting: status === "pending",
      overdueBalance,
      ageWeighted: Math.round(ageWeighted),
      maxDaysOverdue,
      invoiceCount: overdue.length,
      missedPromise,
      promiseStatus: status,
      promisedDate: followup?.promisedDate ?? null,
      lastContact: followup?.createdAt ?? null,
      reason: reason.join("; "),
    };
  });

  // people to call now come first; those waiting on a promise go to the bottom
  return entries.sort((a, b) => Number(a.waiting) - Number(b.waiting) || b.score - a.score);
}

function day(date: Date): string {
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}
