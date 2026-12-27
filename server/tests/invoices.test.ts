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

async function makeCustomer() {
  return Customer.create({ name: "Test Customer", phone: "9876500000", area: "Zone", creditLimit: 1000000 });
}

describe("invoices", () => {
  it("creates an invoice for an existing customer", async () => {
    const customer = await makeCustomer();
    const res = await request(app)
      .post("/api/invoices")
      .send({ customerId: customer._id.toString(), number: "INV-100", amount: 10000, dueDate: "2027-06-01" });
    expect(res.status).toBe(201);
    expect(res.body.balance).toBe(10000);
  });

  it("404s when the customer does not exist", async () => {
    const res = await request(app)
      .post("/api/invoices")
      .send({ customerId: "64b8f5f5f5f5f5f5f5f5f5f5", number: "INV-100", amount: 10000, dueDate: "2027-06-01" });
    expect(res.status).toBe(404);
  });

  it("rejects bad input with a readable 400", async () => {
    const customer = await makeCustomer();
    const res = await request(app)
      .post("/api/invoices")
      .send({ customerId: customer._id.toString(), number: "", amount: -5, dueDate: "not-a-date" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("ValidationError");
  });

  it("returns 409 for a duplicate invoice number", async () => {
    const customer = await makeCustomer();
    const payload = { customerId: customer._id.toString(), number: "INV-DUP", amount: 10000, dueDate: "2027-06-01" };
    const first = await request(app).post("/api/invoices").send(payload);
    expect(first.status).toBe(201);

    const second = await request(app).post("/api/invoices").send(payload);
    expect(second.status).toBe(409);
  });

  it("applies a part payment then a full payment, updating balance and status", async () => {
    const customer = await makeCustomer();
    const created = await request(app)
      .post("/api/invoices")
      .send({ customerId: customer._id.toString(), number: "INV-200", amount: 10000, dueDate: "2027-06-01" });
    const id = created.body._id;

    const part = await request(app).post(`/api/invoices/${id}/payments`).send({ amount: 4000 });
    expect(part.status).toBe(201);
    expect(part.body.balance).toBe(6000);
    expect(part.body.status).toBe("partial");

    const full = await request(app).post(`/api/invoices/${id}/payments`).send({ amount: 6000 });
    expect(full.status).toBe(201);
    expect(full.body.balance).toBe(0);
    expect(full.body.status).toBe("paid");
  });

  it("rejects a payment that overpays the invoice", async () => {
    const customer = await makeCustomer();
    const created = await request(app)
      .post("/api/invoices")
      .send({ customerId: customer._id.toString(), number: "INV-300", amount: 5000, dueDate: "2027-06-01" });
    const id = created.body._id;

    const res = await request(app).post(`/api/invoices/${id}/payments`).send({ amount: 5001 });
    expect(res.status).toBe(400);

    const invoice = await Invoice.findById(id);
    expect(invoice!.balance).toBe(5000);
  });

  it("rejects overpayment from two payments sent together", async () => {
    const customer = await makeCustomer();
    const created = await request(app)
      .post("/api/invoices")
      .send({ customerId: customer._id.toString(), number: "INV-400", amount: 5000, dueDate: "2027-06-01" });
    const id = created.body._id;

    const [first, second] = await Promise.all([
      request(app).post(`/api/invoices/${id}/payments`).send({ amount: 3000 }),
      request(app).post(`/api/invoices/${id}/payments`).send({ amount: 3000 }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 400]);

    const invoice = await Invoice.findById(id);
    expect(invoice!.balance).toBe(2000);
  });

  it("deletes an invoice that has no payments", async () => {
    const customer = await makeCustomer();
    const created = await request(app)
      .post("/api/invoices")
      .send({ customerId: customer._id.toString(), number: "INV-500", amount: 5000, dueDate: "2027-06-01" });
    const id = created.body._id;

    const res = await request(app).delete(`/api/invoices/${id}`);
    expect(res.status).toBe(204);
    expect(await Invoice.findById(id)).toBeNull();
  });

  it("blocks deleting an invoice that already has a payment", async () => {
    const customer = await makeCustomer();
    const created = await request(app)
      .post("/api/invoices")
      .send({ customerId: customer._id.toString(), number: "INV-600", amount: 5000, dueDate: "2027-06-01" });
    const id = created.body._id;
    await request(app).post(`/api/invoices/${id}/payments`).send({ amount: 1000 });

    const res = await request(app).delete(`/api/invoices/${id}`);
    expect(res.status).toBe(409);
    expect(await Invoice.findById(id)).not.toBeNull();
  });

  it("returns 404 when deleting an invoice that does not exist", async () => {
    const res = await request(app).delete("/api/invoices/64b8f5f5f5f5f5f5f5f5f5f5");
    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Invoice not found");
  });

  it("returns 404 for an unknown invoice id", async () => {
    const res = await request(app).get("/api/invoices/64b8f5f5f5f5f5f5f5f5f5f5");
    expect(res.status).toBe(404);
  });

  it("filters invoices by customerId", async () => {
    const a = await makeCustomer();
    const b = await makeCustomer();
    await request(app).post("/api/invoices").send({ customerId: a._id.toString(), number: "INV-A", amount: 1000, dueDate: "2027-06-01" });
    await request(app).post("/api/invoices").send({ customerId: b._id.toString(), number: "INV-B", amount: 1000, dueDate: "2027-06-01" });

    const res = await request(app).get(`/api/invoices?customerId=${a._id.toString()}`);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].number).toBe("INV-A");
  });
});
