import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";

/**
 * Single shared passcode: required in production, optional for local use.
 * This is not a multi-user login.
 */
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;

const password = () => process.env.APP_PASSWORD ?? "";

// without TOKEN_SECRET, tokens last only until the server restarts
const bootSecret = randomBytes(32).toString("hex");
const hmac = (value: string) =>
  createHmac("sha256", process.env.TOKEN_SECRET || bootSecret).update(value).digest("hex");
// the passcode is part of the signed text, so changing it signs everyone out
const sign = (expires: string) => hmac(`${password()}\n${expires}`);

export function assertAuthConfig(): void {
  if (process.env.NODE_ENV === "production" && password() === "") {
    throw new Error("APP_PASSWORD must be set in production");
  }
}

/**
 * Render sits behind Cloudflare, which reports the visitor in CF-Connecting-IP.
 * Elsewhere anyone could send that header, so it is ignored.
 */
function visitor(req: Request): string {
  const reported = process.env.RENDER === "true" ? req.get("cf-connecting-ip") : undefined;
  return network(reported || req.ip || "unknown");
}

/** One IPv6 user usually holds a whole /64, so those addresses are counted together. */
function network(address: string): string {
  // IPv4, including its IPv6-mapped form, stays as it is
  if (!address.includes(":") || address.includes(".")) return address;
  const [head, tail] = address.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(8 - left.length - right.length, 0);
  const groups = [...left, ...Array<string>(zeros).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function isValid(token: string): boolean {
  const [expires, signature] = token.split(".");
  return Boolean(signature) && Number(expires) > Date.now() && safeEqual(signature, sign(expires));
}

const failures = new Map<string, { count: number; since: number }>();

export const authRouter = Router();

authRouter.get("/status", (req, res) => {
  const token = req.get("authorization")?.replace("Bearer ", "") ?? "";
  res.json({ required: password() !== "", signedIn: password() === "" || isValid(token) });
});

authRouter.post("/login", (req, res) => {
  const key = visitor(req);
  const record = failures.get(key);
  const recent = record && Date.now() - record.since < WINDOW_MS ? record : { count: 0, since: Date.now() };
  if (recent.count >= MAX_FAILURES) {
    res.status(429).json({ error: "TooManyRequests", message: "Too many attempts. Try again in a few minutes." });
    return;
  }
  const given = typeof req.body?.password === "string" ? req.body.password : "";
  if (password() === "" || !safeEqual(hmac(given), hmac(password()))) {
    failures.set(key, { count: recent.count + 1, since: recent.since });
    res.status(401).json({ error: "Unauthorized", message: "Wrong passcode" });
    return;
  }
  failures.delete(key);
  const expires = String(Date.now() + TOKEN_TTL_MS);
  res.json({ token: `${expires}.${sign(expires)}` });
});

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (password() === "" || isValid(req.get("authorization")?.replace("Bearer ", "") ?? "")) {
    next();
    return;
  }
  res.status(401).json({ error: "Unauthorized", message: "Sign in to continue" });
}
