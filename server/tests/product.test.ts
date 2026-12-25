import { beforeAll, afterAll, afterEach, describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { startTestDb, stopTestDb, clearTestDb } from "./setup.js";
import { Customer } from "../src/models/Customer.js";
import { Invoice } from "../src/models/Invoice.js";
import { promiseStatus } from "../src/services/promise.js";

const app = createApp();
const DAY = 24 * 60 * 60 * 1000;
const ago = (n: number) => new Date(Date.now() - n * DAY);

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(async () => {
  delete process.env.APP_PASSWORD;
  await clearTestDb();
});

const makeCustomer = (creditLimit = 0, name = "Shop") =>
  Customer.create({ name, phone: "9876500000", area: "Zone", creditLimit });

describe("promise status", () => {
  const promise = { createdAt: ago(10), promisedDate: ago(3), promisedAmount: 500 };

  it("is kept when enough was paid in time", () => {
    expect(promiseStatus(promise, [{ amount: 500, paidAt: ago(4) }])).toBe("kept");
  });
  it("is broken when only part was paid", () => {
    expect(promiseStatus(promise, [{ amount: 499, paidAt: ago(4) }])).toBe("broken");
  });
  it("ignores money paid before the promise or after its day", () => {
    expect(promiseStatus(promise, [{ amount: 500, paidAt: ago(20) }, { amount: 500, paidAt: ago(1) }])).toBe("broken");
  });
  it("is pending until the promised day is over", () => {
    expect(promiseStatus({ ...promise, promisedDate: ago(-2) }, [])).toBe("pending");
  });
});

describe("credit limit", () => {
  it("blocks an invoice that would exceed it, unless explicitly allowed", async () => {
    const customer = await makeCustomer(1000);
    const body = { customerId: customer.id, number: "A", amount: 1001, dueDate: "2027-01-01" };
    const blocked = await request(app).post("/api/invoices").send(body);
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/credit limit/);
    const allowed = await request(app).post("/api/invoices").send({ ...body, allowOverLimit: true });
    expect(allowed.status).toBe(201);
  });
});

describe("call list and dashboard", () => {
  it("moves customers with a live promise below those to call now", async () => {
    const big = await makeCustomer(0, "Big");
    const small = await makeCustomer(0, "Small");
    await Invoice.create({ customerId: big._id, number: "B", amount: 90000, balance: 90000, dueDate: ago(40) });
    await Invoice.create({ customerId: small._id, number: "S", amount: 100, balance: 100, dueDate: ago(5) });
    await request(app).post(`/api/customers/${big.id}/followups`).send({ note: "soon", promisedDate: ago(-3).toISOString() });

    const res = await request(app).get("/api/priorities");
    expect(res.body.map((e: { customerName: string }) => e.customerName)).toEqual(["Small", "Big"]);
    expect(res.body[1].waiting).toBe(true);
  });

  it("totals outstanding money by age and counts recent collections", async () => {
    const customer = await makeCustomer();
    const invoices: [number, number][] = [[-3, 100], [10, 200], [45, 300], [90, 400]];
    for (const [days, amount] of invoices) {
      await Invoice.create({ customerId: customer._id, number: `N${days}`, amount, balance: amount, dueDate: ago(days) });
    }
    await request(app).post(`/api/invoices/${(await Invoice.findOne({ number: "N90" }))!.id}/payments`).send({ amount: 150, mode: "upi" });

    const { body } = await request(app).get("/api/dashboard");
    expect(body.ageing).toEqual({ notDue: 100, days1to30: 200, days31to60: 300, over60: 250 });
    expect(body.outstanding).toBe(850);
    expect(body.overdue).toBe(750);
    expect(body.dueNext7Days).toBe(100);
    expect(body.collectedLast30Days).toBe(150);
    expect(body.recentPayments[0].mode).toBe("upi");
  });
});

describe("passcode", () => {
  it("is off when APP_PASSWORD is unset", async () => {
    expect((await request(app).get("/api/customers")).status).toBe(200);
  });
  it("protects the API and accepts a signed-in token", async () => {
    process.env.APP_PASSWORD = "test-only-passcode";
    expect((await request(app).get("/api/customers")).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send({ password: "wrong" })).status).toBe(401);
    const { body } = await request(app).post("/api/auth/login").send({ password: "test-only-passcode" });
    const ok = await request(app).get("/api/customers").set("Authorization", `Bearer ${body.token}`);
    expect(ok.status).toBe(200);
    const forged = await request(app).get("/api/customers").set("Authorization", `Bearer 9999999999999.abc`);
    expect(forged.status).toBe(401);
  });
});
