import { createHmac, timingSafeEqual } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";

/**
 * Optional single shared passcode. Set APP_PASSWORD to protect a deployment;
 * leave it unset for local use. This is not a multi-user login.
 */
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;

const password = () => process.env.APP_PASSWORD ?? "";
const sign = (value: string) => createHmac("sha256", password()).update(value).digest("hex");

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
  const key = req.ip ?? "unknown";
  const record = failures.get(key);
  const recent = record && Date.now() - record.since < WINDOW_MS ? record : { count: 0, since: Date.now() };
  if (recent.count >= MAX_FAILURES) {
    res.status(429).json({ error: "TooManyRequests", message: "Too many attempts. Try again in a few minutes." });
    return;
  }
  const given = typeof req.body?.password === "string" ? req.body.password : "";
  if (password() === "" || !safeEqual(sign(given), sign(password()))) {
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
