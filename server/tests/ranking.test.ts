import { describe, it, expect } from "vitest";
import { rankingScore } from "../src/services/ranking.js";

function dueDaysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

describe("rankingScore", () => {
  it("is zero when not yet due", () => {
    expect(rankingScore({ balance: 10000, dueDate: dueDaysAgo(-5) }, false)).toBe(0);
  });

  it("is zero when the balance is fully paid", () => {
    expect(rankingScore({ balance: 0, dueDate: dueDaysAgo(40) }, false)).toBe(0);
  });

  it("uses age factor 1 up to and including 30 days overdue", () => {
    expect(rankingScore({ balance: 1000, dueDate: dueDaysAgo(30) }, false)).toBe(1000);
  });

  it("uses age factor 1.5 starting at 31 days overdue", () => {
    expect(rankingScore({ balance: 1000, dueDate: dueDaysAgo(31) }, false)).toBe(1500);
  });

  it("keeps age factor 1.5 up to and including 60 days overdue", () => {
    expect(rankingScore({ balance: 1000, dueDate: dueDaysAgo(60) }, false)).toBe(1500);
  });

  it("uses age factor 2 starting at 61 days overdue", () => {
    expect(rankingScore({ balance: 1000, dueDate: dueDaysAgo(61) }, false)).toBe(2000);
  });

  it("multiplies by 1.25 after a missed promise", () => {
    expect(rankingScore({ balance: 1000, dueDate: dueDaysAgo(31) }, true)).toBe(1875);
  });
});
