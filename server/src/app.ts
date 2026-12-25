import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import { customersRouter } from "./routes/customers.js";
import { invoicesRouter } from "./routes/invoices.js";
import { prioritiesRouter } from "./routes/priorities.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { authRouter, requireAuth } from "./middleware/auth.js";
import { notFoundHandler, errorHandler } from "./middleware/errors.js";

export function createApp() {
  const app = express();

  app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173" }));
  app.use(express.json());

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRouter);
  app.use("/api", requireAuth);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/customers", customersRouter);
  app.use("/api/invoices", invoicesRouter);
  app.use("/api/priorities", prioritiesRouter);

  const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
  if (process.env.NODE_ENV === "production" && existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
