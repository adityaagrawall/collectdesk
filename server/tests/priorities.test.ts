import { beforeAll, afterAll, afterEach, describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { startTestDb, stopTestDb, clearTestDb } from "./setup.js";
import { Customer } from "../src/models/Customer.js";
import { Invoice } from "../src/models/Invoice.js";

const app = createApp();

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

describe("priorities", () => {
  it("ranks the most overdue, highest-balance customer first", async () => {
    const low = await Customer.create({ name: "Low", phone: "1", area: "X", creditLimit: 1000 });
    const high = await Customer.create({ name: "High", phone: "2", area: "X", creditLimit: 1000 });

    await Invoice.create({ customerId: low._id, number: "L1", amount: 1000, balance: 1000, dueDate: daysAgo(31), payments: [] });
    await Invoice.create({ customerId: high._id, number: "H1", amount: 5000, balance: 5000, dueDate: daysAgo(61), payments: [] });

    const res = await request(app).get("/api/priorities");
    expect(res.status).toBe(200);
    expect(res.body[0].customerName).toBe("High");
    expect(res.body[1].customerName).toBe("Low");
  });

  it("excludes invoices that are not yet due or already paid", async () => {
    const customer = await Customer.create({ name: "Fine", phone: "1", area: "X", creditLimit: 1000 });
    await Invoice.create({ customerId: customer._id, number: "F1", amount: 1000, balance: 1000, dueDate: daysAgo(-5), payments: [] });
    await Invoice.create({ customerId: customer._id, number: "F2", amount: 1000, balance: 0, dueDate: daysAgo(40), payments: [] });

    const res = await request(app).get("/api/priorities");
    expect(res.body).toHaveLength(0);
  });

  it("names a missed promise in the reason text", async () => {
    const customer = await Customer.create({ name: "Promiser", phone: "1", area: "X", creditLimit: 1000 });
    await Invoice.create({ customerId: customer._id, number: "P1", amount: 1000, balance: 1000, dueDate: daysAgo(35), payments: [] });
    await request(app)
      .post(`/api/customers/${customer._id}/followups`)
      .send({ note: "Promised to pay", promisedDate: daysAgo(2).toISOString() });

    const res = await request(app).get("/api/priorities");
    expect(res.body[0].missedPromise).toBe(true);
    expect(res.body[0].reason).toMatch(/missed a promised payment/);
  });

  it("does not treat an invoice as overdue on its due date", async () => {
    const customer = await Customer.create({ name: "Today", phone: "1", area: "X", creditLimit: 1000 });
    await Invoice.create({ customerId: customer._id, number: "T1", amount: 1000, balance: 1000, dueDate: new Date(Date.now() - 60_000), payments: [] });

    const res = await request(app).get("/api/priorities");
    expect(res.body).toHaveLength(0);
  });

  it("judges promises by the most recently logged follow-up", async () => {
    const customer = await Customer.create({ name: "Rescheduled", phone: "1", area: "X", creditLimit: 1000 });
    await Invoice.create({ customerId: customer._id, number: "R1", amount: 1000, balance: 1000, dueDate: daysAgo(35), payments: [] });
    for (const promisedDate of [daysAgo(-10), daysAgo(3)]) {
      await request(app)
        .post(`/api/customers/${customer._id}/followups`)
        .send({ note: "promise", promisedDate: promisedDate.toISOString() });
    }

    const res = await request(app).get("/api/priorities");
    expect(res.body[0].missedPromise).toBe(true);
  });
});
