import type { InvoiceDoc } from "../models/Invoice.js";

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function ageFactor(daysOverdue: number): number {
  if (daysOverdue <= 30) return 1;
  if (daysOverdue <= 60) return 1.5;
  return 2;
}

/**
 * score = overdue balance x age factor, x1.25 after a missed promise.
 * Starting heuristic, not a validated model (see README).
 */
export function rankingScore(invoice: Pick<InvoiceDoc, "balance" | "dueDate">, missedPromise: boolean): number {
  const daysOverdue = Math.floor((Date.now() - invoice.dueDate.getTime()) / MS_PER_DAY);
  if (daysOverdue <= 0 || invoice.balance <= 0) return 0;
  const base = invoice.balance * ageFactor(daysOverdue);
  return missedPromise ? base * 1.25 : base;
}

export function daysOverdueOf(dueDate: Date): number {
  return Math.floor((Date.now() - dueDate.getTime()) / MS_PER_DAY);
}
