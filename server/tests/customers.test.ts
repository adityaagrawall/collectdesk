import { beforeAll, afterAll, afterEach, describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { startTestDb, stopTestDb, clearTestDb } from "./setup.js";
import { Customer } from "../src/models/Customer.js";
import { Invoice } from "../src/models/Invoice.js";
import { Followup } from "../src/models/Followup.js";

const app = createApp();

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

describe("customers", () => {
  it("creates a customer", async () => {
    const res = await request(app)
      .post("/api/customers")
      .send({ name: "Ramesh Traders", phone: "9876500001", area: "Market Road", creditLimit: 500000 });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Ramesh Traders");
  });

  it("rejects an invalid customer with a readable 400", async () => {
    const res = await request(app).post("/api/customers").send({ name: "", phone: "1", area: "", creditLimit: -5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("ValidationError");
    expect(typeof res.body.message).toBe("string");
  });

  it("lists and searches customers by name or phone", async () => {
    await Customer.create([
      { name: "Ramesh Traders", phone: "9876500001", area: "A", creditLimit: 1000 },
      { name: "Sita General Store", phone: "9876500002", area: "B", creditLimit: 1000 },
    ]);

    const all = await request(app).get("/api/customers");
    expect(all.body).toHaveLength(2);

    const byName = await request(app).get("/api/customers?search=ramesh");
    expect(byName.body).toHaveLength(1);
    expect(byName.body[0].name).toBe("Ramesh Traders");

    const byPhone = await request(app).get("/api/customers?search=500002");
    expect(byPhone.body).toHaveLength(1);
    expect(byPhone.body[0].name).toBe("Sita General Store");

    const none = await request(app).get("/api/customers?search=nomatch");
    expect(none.body).toHaveLength(0);
  });

  it("ignores spaces and dashes when searching by phone", async () => {
    await Customer.create([
      { name: "Spaced", phone: "98765 43210", area: "A", creditLimit: 0 },
      { name: "Dashed", phone: "91234-56789", area: "B", creditLimit: 0 },
    ]);
    const names = async (search: string) =>
      (await request(app).get("/api/customers").query({ search })).body.map((c: { name: string }) => c.name);

    expect(await names("9876543210")).toEqual(["Spaced"]);
    expect(await names("91234 567")).toEqual(["Dashed"]);
    expect(await names("-")).toEqual(["Dashed"]);
  });

  it("404s for an unknown customer id", async () => {
    const res = await request(app).get("/api/customers/64b8f5f5f5f5f5f5f5f5f5f5");
    expect(res.status).toBe(404);
  });

  it("400s for a malformed customer id", async () => {
    const res = await request(app).get("/api/customers/not-an-id");
    expect(res.status).toBe(400);
  });

  it("updates a customer", async () => {
    const customer = await Customer.create({ name: "Old Name", phone: "123", area: "X", creditLimit: 10 });
    const res = await request(app).patch(`/api/customers/${customer._id}`).send({ name: "New Name" });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("New Name");
  });

  it("blocks deleting a customer who still owes money", async () => {
    const customer = await Customer.create({ name: "Debtor", phone: "123", area: "X", creditLimit: 10000 });
    await Invoice.create({
      customerId: customer._id,
      number: "INV-1",
      amount: 1000,
      balance: 1000,
      dueDate: new Date(),
      payments: [],
    });

    const res = await request(app).delete(`/api/customers/${customer._id}`);
    expect(res.status).toBe(409);

    const stillThere = await Customer.findById(customer._id);
    expect(stillThere).not.toBeNull();
  });

  it("removes a deleted customer's settled invoices and follow-ups", async () => {
    const customer = await Customer.create({ name: "Settled", phone: "123", area: "X", creditLimit: 10000 });
    await Invoice.create({ customerId: customer._id, number: "S-1", amount: 1000, balance: 0, dueDate: new Date(), payments: [] });
    await Followup.create({ customerId: customer._id, note: "done", promisedDate: new Date() });

    const res = await request(app).delete(`/api/customers/${customer._id}`);
    expect(res.status).toBe(204);
    expect(await Invoice.countDocuments()).toBe(0);
    expect(await Followup.countDocuments()).toBe(0);
  });

  it("allows deleting a customer with no outstanding balance", async () => {
    const customer = await Customer.create({ name: "PaidUp", phone: "123", area: "X", creditLimit: 10000 });
    const res = await request(app).delete(`/api/customers/${customer._id}`);
    expect(res.status).toBe(204);

    const gone = await Customer.findById(customer._id);
    expect(gone).toBeNull();
  });
});
