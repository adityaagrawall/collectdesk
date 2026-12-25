import { beforeAll, afterAll, afterEach, describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { startTestDb, stopTestDb, clearTestDb } from "./setup.js";
import { Customer } from "../src/models/Customer.js";

const app = createApp();

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

describe("follow-ups", () => {
  it("logs a follow-up with a promised date", async () => {
    const customer = await Customer.create({ name: "C", phone: "123", area: "X", creditLimit: 1000 });
    const res = await request(app)
      .post(`/api/customers/${customer._id}/followups`)
      .send({ note: "Will pay Friday", promisedDate: "2026-01-10" });
    expect(res.status).toBe(201);
    expect(res.body.note).toBe("Will pay Friday");
  });

  it("404s when the customer does not exist", async () => {
    const res = await request(app)
      .post("/api/customers/64b8f5f5f5f5f5f5f5f5f5f5/followups")
      .send({ note: "x", promisedDate: "2026-01-10" });
    expect(res.status).toBe(404);
  });

  it("400s on a missing note", async () => {
    const customer = await Customer.create({ name: "C", phone: "123", area: "X", creditLimit: 1000 });
    const res = await request(app)
      .post(`/api/customers/${customer._id}/followups`)
      .send({ note: "", promisedDate: "2026-01-10" });
    expect(res.status).toBe(400);
  });

  it("returns a 400, not a 500, for a malformed JSON body", async () => {
    const res = await request(app).post("/api/customers").set("Content-Type", "application/json").send("{");
    expect(res.status).toBe(400);
  });

  it("lists follow-ups for a customer, newest first", async () => {
    const customer = await Customer.create({ name: "C", phone: "123", area: "X", creditLimit: 1000 });
    await request(app).post(`/api/customers/${customer._id}/followups`).send({ note: "first", promisedDate: "2026-01-05" });
    await request(app).post(`/api/customers/${customer._id}/followups`).send({ note: "second", promisedDate: "2026-01-10" });

    const res = await request(app).get(`/api/customers/${customer._id}/followups`);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].note).toBe("second");
  });
});
