import { Invoice } from "../models/Invoice.js";
import { Customer } from "../models/Customer.js";
import { daysOverdueOf, MS_PER_DAY } from "./ranking.js";
import { getPriorityList } from "./priorityService.js";

/** Totals are computed in memory, which is fine at a single distributor's volume. */
export async function getDashboard() {
  const [invoices, customers, priorities] = await Promise.all([
    Invoice.find().lean(),
    Customer.find().lean(),
    getPriorityList(),
  ]);
  const nameOf = new Map(customers.map((c) => [c._id.toString(), c.name]));
  const now = Date.now();

  const ageing = { notDue: 0, days1to30: 0, days31to60: 0, over60: 0 };
  let dueNext7Days = 0;
  for (const invoice of invoices) {
    if (invoice.balance <= 0) continue;
    const days = daysOverdueOf(invoice.dueDate);
    if (days <= 0) {
      ageing.notDue += invoice.balance;
      if (invoice.dueDate.getTime() - now <= 7 * MS_PER_DAY) dueNext7Days += invoice.balance;
    } else if (days <= 30) ageing.days1to30 += invoice.balance;
    else if (days <= 60) ageing.days31to60 += invoice.balance;
    else ageing.over60 += invoice.balance;
  }

  const payments = invoices.flatMap((invoice) =>
    invoice.payments.map((p) => ({
      id: p._id.toString(),
      amount: p.amount,
      paidAt: p.paidAt,
      mode: p.mode ?? "cash",
      invoiceNumber: invoice.number,
      customerId: invoice.customerId.toString(),
      customerName: nameOf.get(invoice.customerId.toString()) ?? "Unknown",
    }))
  );

  const today = new Date();
  const monthly = Array.from({ length: 6 }, (_, index) => {
    const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5 + index, 1);
    const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 4 + index, 1);
    return {
      month: new Date(start).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
      amount: payments
        .filter((p) => p.paidAt.getTime() >= start && p.paidAt.getTime() < end)
        .reduce((sum, p) => sum + p.amount, 0),
    };
  });

  const overdue = ageing.days1to30 + ageing.days31to60 + ageing.over60;
  return {
    outstanding: ageing.notDue + overdue,
    overdue,
    dueNext7Days,
    collectedLast30Days: payments
      .filter((p) => now - p.paidAt.getTime() <= 30 * MS_PER_DAY)
      .reduce((sum, p) => sum + p.amount, 0),
    customersOverdue: priorities.length,
    brokenPromises: priorities.filter((p) => p.missedPromise).length,
    ageing,
    monthly,
    recentPayments: payments.sort((a, b) => b.paidAt.getTime() - a.paidAt.getTime()).slice(0, 6),
    callFirst: priorities.filter((p) => !p.waiting).slice(0, 4),
  };
}
