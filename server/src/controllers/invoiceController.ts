import type { Request, Response } from "express";
import * as invoiceService from "../services/invoiceService.js";
import { param } from "../middleware/errors.js";

export async function list(req: Request, res: Response) {
  const customerId = typeof req.query.customerId === "string" ? req.query.customerId : undefined;
  const invoices = await invoiceService.listInvoices(customerId);
  res.json(invoices);
}

export async function getOne(req: Request, res: Response) {
  const invoice = await invoiceService.getInvoice(param(req, "id"));
  res.json(invoice);
}

export async function create(req: Request, res: Response) {
  const invoice = await invoiceService.createInvoice(req.body);
  res.status(201).json(invoice);
}

export async function addPayment(req: Request, res: Response) {
  const invoice = await invoiceService.addPayment(param(req, "id"), req.body);
  res.status(201).json(invoice);
}

export async function remove(req: Request, res: Response) {
  await invoiceService.deleteInvoice(param(req, "id"));
  res.status(204).send();
}
