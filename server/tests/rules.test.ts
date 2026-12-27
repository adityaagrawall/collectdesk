import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { startTestDb, stopTestDb, clearTestDb } from "./setup.js";
import { Customer } from "../src/models/Customer.js";
import { Invoice } from "../src/models/Invoice.js";
import { Followup } from "../src/models/Followup.js";
import { rankingScore } from "../src/services/ranking.js";
import { promiseStatus } from "../src/services/promise.js";

const app = createApp();
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-06-15T12:00:00.000Z");
/** `days` before the frozen clock, shifted by `ms` (negative days are in the future) */
const ago = (days: number, ms = 0) => new Date(NOW.getTime() - days * DAY + ms);

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(() => {
  // only Date is faked, so the database driver's timers keep running
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(async () => {
  vi.useRealTimers();
  await clearTestDb();
});

describe("rankingScore day boundaries", () => {
  it.each([
    ["due this instant", ago(0), 0],
    ["1 ms short of a full day overdue", ago(1, 1), 0],
    ["exactly 1 day overdue", ago(1), 1000],
    ["1 ms short of 31 days", ago(31, 1), 1000],
    ["1 ms short of 61 days", ago(61, 1), 1500],
  ])("%s", (_name, dueDate, score) => {
    expect(rankingScore({ balance: 1000, dueDate }, false)).toBe(score);
  });

  it.each([
    [30, 1250],
    [61, 2500],
  ])("applies the missed-promise multiplier at %i days", (days, score) => {
    expect(rankingScore({ balance: 1000, dueDate: ago(days) }, true)).toBe(score);
  });
});

describe("promise status boundaries", () => {
  const promise = { createdAt: ago(10), promisedDate: ago(3), promisedAmount: 500 };
  const paid = (amount: number, paidAt: Date) => ({ amount, paidAt });

  it.each([
    ["at the moment the promise was logged", ago(10), "kept"],
    ["1 ms before it was logged", ago(10, -1), "broken"],
    ["in the last ms of the promised day", ago(2, -1), "kept"],
    ["as soon as the promised day is over", ago(2), "broken"],
  ])("judges a payment made %s", (_name, paidAt, status) => {
    expect(promiseStatus(promise, [paid(500, paidAt)])).toBe(status);
  });

  it("adds part payments up to exactly the promised amount", () => {
    expect(promiseStatus(promise, [paid(200, ago(5)), paid(300, ago(4))])).toBe("kept");
  });

  it("accepts any payment when no amount was promised", () => {
    const open = { createdAt: ago(10), promisedDate: ago(3) };
    expect(promiseStatus(open, [paid(1, ago(4))])).toBe("kept");
    expect(promiseStatus(open, [])).toBe("broken");
  });

  it("stays pending on a part payment until the last ms of the promised day", () => {
    const today = { ...promise, promisedDate: ago(1, 1) };
    expect(promiseStatus(today, [paid(499, ago(2))])).toBe("pending");
  });

  it("turns broken the moment the promised day is over", () => {
    expect(promiseStatus({ ...promise, promisedDate: ago(1) }, [])).toBe("broken");
  });
});

describe("call list rules", () => {
  let invoiceNo = 0;

  const makeCustomer = (name: string) =>
    Customer.create({ name, phone: "9876500000", area: "Zone", creditLimit: 0 });

  type CustomerRef = { _id: unknown };

  const bill = (customer: CustomerRef, balance: number, dueDate: Date) =>
    Invoice.create({
      customerId: customer._id,
      number: `R${++invoiceNo}`,
      amount: balance,
      balance,
      dueDate,
      payments: [],
    });

  async function logPromise(customer: CustomerRef, loggedAt: Date, promisedDate: Date, promisedAmount?: number) {
    vi.setSystemTime(loggedAt);
    await Followup.create({ customerId: customer._id, note: "promise", promisedDate, promisedAmount });
    vi.setSystemTime(NOW);
  }

  const list = async () => (await request(app).get("/api/priorities")).body;

  it("weights each invoice by its own age and ignores money not yet due", async () => {
    const c = await makeCustomer("Mixed");
    await bill(c, 1000, ago(10));
    await bill(c, 1000, ago(45));
    await bill(c, 1000, ago(90));
    await bill(c, 7000, ago(-5));

    const [entry] = await list();
    expect(entry).toMatchObject({
      score: 4500,
      ageWeighted: 4500,
      overdueBalance: 3000,
      invoiceCount: 3,
      maxDaysOverdue: 90,
      missedPromise: false,
    });
  });

  it("multiplies the whole weighted total by 1.25 and rounds only at the end", async () => {
    const c = await makeCustomer("Broke");
    await bill(c, 1001, ago(45)); // 1501.5 weighted, 1876.875 with the penalty
    await logPromise(c, ago(10), ago(3));

    const [entry] = await list();
    expect(entry).toMatchObject({ score: 1877, ageWeighted: 1502, missedPromise: true });
  });

  it("includes an invoice only once a full day has passed", async () => {
    await bill(await makeCustomer("Full day"), 1000, ago(1));
    await bill(await makeCustomer("Not quite"), 1000, ago(1, 1));

    const entries = await list();
    expect(entries.map((e: { customerName: string }) => e.customerName)).toEqual(["Full day"]);
    expect(entries[0].score).toBe(1000);
  });

  it.each([
    [30, "low"],
    [31, "medium"],
    [60, "medium"],
    [61, "high"],
  ])("rates %i days overdue as %s", async (days, level) => {
    await bill(await makeCustomer("Aged"), 1000, ago(days));
    expect((await list())[0].level).toBe(level);
  });

  it("rates a recent invoice high after a broken promise", async () => {
    const c = await makeCustomer("Broke early");
    await bill(c, 1000, ago(5));
    await logPromise(c, ago(4), ago(2));

    expect((await list())[0]).toMatchObject({ level: "high", score: 1250 });
  });

  it("orders by score within those to call now and within those waiting", async () => {
    const rows: [string, number, boolean][] = [
      ["Wait small", 1000, true],
      ["Now small", 100, false],
      ["Wait big", 9000, true],
      ["Now big", 500, false],
    ];
    for (const [name, balance, waiting] of rows) {
      const c = await makeCustomer(name);
      await bill(c, balance, ago(5));
      if (waiting) await logPromise(c, ago(1), ago(-3));
    }

    const entries = await list();
    expect(entries.map((e: { customerName: string }) => e.customerName)).toEqual([
      "Now big",
      "Now small",
      "Wait big",
      "Wait small",
    ]);
    expect(entries[2]).toMatchObject({ waiting: true, promiseStatus: "pending", score: 9000, missedPromise: false });
  });

  it("counts a payment on a now-settled invoice towards keeping the promise", async () => {
    const c = await makeCustomer("Kept");
    await bill(c, 1000, ago(20));
    await Invoice.create({
      customerId: c._id,
      number: "SETTLED",
      amount: 500,
      balance: 0,
      dueDate: ago(30),
      payments: [{ amount: 500, paidAt: ago(4) }],
    });
    await logPromise(c, ago(10), ago(3), 500);

    const [entry] = await list();
    expect(entry).toMatchObject({ promiseStatus: "kept", missedPromise: false, waiting: false, score: 1000 });
  });

  it("drops the penalty when a newer promise replaces a broken one", async () => {
    const c = await makeCustomer("Rescheduled");
    await bill(c, 1000, ago(35));
    await logPromise(c, ago(10), ago(5));
    await logPromise(c, ago(1), ago(-3));

    const [entry] = await list();
    expect(entry).toMatchObject({ promiseStatus: "pending", waiting: true, score: 1500 });
  });
});
