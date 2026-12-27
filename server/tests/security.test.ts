import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { assertAuthConfig } from "../src/middleware/auth.js";

const app = createApp();
const PASSCODE = "test-only-passcode";

beforeEach(() => {
  vi.stubEnv("APP_PASSWORD", PASSCODE);
  vi.stubEnv("TOKEN_SECRET", "test-only-token-secret");
  vi.stubEnv("RENDER", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const login = (password: string, visitor?: string) => {
  const req = request(app).post("/api/auth/login");
  if (visitor) req.set("CF-Connecting-IP", visitor);
  return req.send({ password });
};
const signedIn = async (token: string) =>
  (await request(app).get("/api/auth/status").set("Authorization", `Bearer ${token}`)).body.signedIn;
const failTenTimes = async (visitor: (attempt: number) => string) => {
  for (let i = 0; i < 10; i++) expect((await login("wrong", visitor(i))).status).toBe(401);
};

describe("startup check", () => {
  it("refuses production without a passcode", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_PASSWORD", "");
    expect(() => assertAuthConfig()).toThrow("APP_PASSWORD");
  });

  it("allows production with a passcode, and local use without one", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => assertAuthConfig()).not.toThrow();
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APP_PASSWORD", "");
    expect(() => assertAuthConfig()).not.toThrow();
  });
});

describe("login tokens", () => {
  it("rejects a token signed with the passcode", async () => {
    const expires = String(Date.now() + 60_000);
    const forged = createHmac("sha256", PASSCODE).update(expires).digest("hex");
    expect(await signedIn(`${expires}.${forged}`)).toBe(false);
    expect(await signedIn((await login(PASSCODE)).body.token)).toBe(true);
  });

  it("signs everyone out when the passcode changes", async () => {
    const { body } = await login(PASSCODE);
    vi.stubEnv("APP_PASSWORD", "another-passcode");
    expect(await signedIn(body.token)).toBe(false);
  });
});

// each test uses its own addresses, since failed attempts are remembered between tests
describe("login limit", () => {
  it("locks out one visitor on Render without blocking another", async () => {
    vi.stubEnv("RENDER", "true");
    await failTenTimes(() => "203.0.113.1");
    expect((await login(PASSCODE, "203.0.113.1")).status).toBe(429);
    expect((await login(PASSCODE, "203.0.113.2")).status).toBe(200);
  });

  it("counts addresses in one IPv6 /64 as the same visitor", async () => {
    vi.stubEnv("RENDER", "true");
    await failTenTimes((i) => `2001:db8:0:1::${i + 1}`);
    expect((await login(PASSCODE, "2001:0DB8:0000:0001:ffff:ffff:ffff:ffff")).status).toBe(429);
    expect((await login(PASSCODE, "2001:db8:0:2::1")).status).toBe(200);
  });

  it("ignores the visitor header off Render", async () => {
    await failTenTimes((i) => `198.51.100.${i}`);
    expect((await login(PASSCODE, "198.51.100.99")).status).toBe(429);
  });
});
