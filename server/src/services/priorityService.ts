import { Invoice } from "../models/Invoice.js";
import { Customer } from "../models/Customer.js";
import { rankingScore, daysOverdueOf, MS_PER_DAY } from "./ranking.js";
import { latestFollowupByCustomer } from "./followupService.js";

export interface PriorityEntry {
  customerId: string;
  customerName: string;
  phone: string;
  score: number;
  overdueBalance: number;
  maxDaysOverdue: number;
  invoiceCount: number;
  missedPromise: boolean;
  promisedDate: Date | null;
  reason: string;
}

export async function getPriorityList(): Promise<PriorityEntry[]> {
  const overdueInvoices = await Invoice.find({
    balance: { $gt: 0 },
    // an invoice is overdue only once a full day has passed since its due date
    dueDate: { $lte: new Date(Date.now() - MS_PER_DAY) },
  }).lean();

  if (overdueInvoices.length === 0) return [];

  const customerIds = [...new Set(overdueInvoices.map((i) => i.customerId.toString()))];
  const [customers, latestFollowups] = await Promise.all([
    Customer.find({ _id: { $in: customerIds } }).lean(),
    latestFollowupByCustomer(customerIds),
  ]);
  const customerById = new Map(customers.map((c) => [c._id.toString(), c]));

  const byCustomer = new Map<
    string,
    { score: number; overdueBalance: number; maxDaysOverdue: number; invoiceCount: number }
  >();

  for (const invoice of overdueInvoices) {
    const key = invoice.customerId.toString();
    const followup = latestFollowups.get(key);
    const missedPromise = Boolean(followup && daysOverdueOf(followup.promisedDate) > 0);
    const score = rankingScore(invoice, missedPromise);
    const days = daysOverdueOf(invoice.dueDate);
    const existing = byCustomer.get(key) ?? { score: 0, overdueBalance: 0, maxDaysOverdue: 0, invoiceCount: 0 };
    byCustomer.set(key, {
      score: existing.score + score,
      overdueBalance: existing.overdueBalance + invoice.balance,
      maxDaysOverdue: Math.max(existing.maxDaysOverdue, days),
      invoiceCount: existing.invoiceCount + 1,
    });
  }

  const entries: PriorityEntry[] = [];
  for (const [customerId, agg] of byCustomer) {
    const customer = customerById.get(customerId);
    if (!customer) continue;
    const followup = latestFollowups.get(customerId);
    const missedPromise = Boolean(followup && daysOverdueOf(followup.promisedDate) > 0);
    const reasonParts = [
      `₹${(agg.overdueBalance / 100).toFixed(2)} overdue across ${agg.invoiceCount} invoice(s)`,
      `up to ${agg.maxDaysOverdue} day(s) overdue`,
    ];
    if (missedPromise && followup) {
      reasonParts.push(`missed a promised payment due ${followup.promisedDate.toISOString().slice(0, 10)}`);
    }
    entries.push({
      customerId,
      customerName: customer.name,
      phone: customer.phone,
      score: Math.round(agg.score),
      overdueBalance: agg.overdueBalance,
      maxDaysOverdue: agg.maxDaysOverdue,
      invoiceCount: agg.invoiceCount,
      missedPromise,
      promisedDate: followup?.promisedDate ?? null,
      reason: reasonParts.join("; "),
    });
  }

  entries.sort((a, b) => b.score - a.score);
  return entries;
}
