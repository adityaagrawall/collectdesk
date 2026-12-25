import { daysOverdueOf, MS_PER_DAY } from "./ranking.js";

export type PromiseStatus = "kept" | "broken" | "pending";

/**
 * A promise is kept when the money paid between logging it and the end of the
 * promised day covers the promised amount (any payment, if no amount was given).
 */
export function promiseStatus(
  promise: { createdAt: Date; promisedDate: Date; promisedAmount?: number | null },
  payments: { amount: number; paidAt: Date }[]
): PromiseStatus {
  const from = promise.createdAt.getTime();
  const until = promise.promisedDate.getTime() + MS_PER_DAY;
  const paid = payments
    .filter((p) => p.paidAt.getTime() >= from && p.paidAt.getTime() < until)
    .reduce((sum, p) => sum + p.amount, 0);
  if (paid > 0 && paid >= (promise.promisedAmount ?? 1)) return "kept";
  return daysOverdueOf(promise.promisedDate) > 0 ? "broken" : "pending";
}
