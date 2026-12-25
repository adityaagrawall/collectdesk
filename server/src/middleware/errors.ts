import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";

export class AppError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "AppError";
  }
}

export function asyncHandler<T extends (req: Request, res: Response, next: NextFunction) => Promise<unknown>>(
  fn: T
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export function param(req: Request, key: string): string {
  const value = req.params[key];
  return Array.isArray(value) ? value[0] : value;
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ error: "NotFound", message: `No route for ${req.method} ${req.path}` });
}

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.name, message: err.message });
    return;
  }
  if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type === "entity.parse.failed") {
    res.status(400).json({ error: "BadRequest", message: "Request body is not valid JSON" });
    return;
  }
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ error: "BadRequest", message: `Invalid ${err.path}: ${err.value}` });
    return;
  }
  if (err && typeof err === "object" && "code" in err && (err as { code?: number }).code === 11000) {
    res.status(409).json({ error: "Conflict", message: "Duplicate value violates a unique constraint" });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "InternalError", message: "Something went wrong" });
}
