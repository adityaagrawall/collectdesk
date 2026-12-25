import type { Request, Response } from "express";
import * as customerService from "../services/customerService.js";
import { param } from "../middleware/errors.js";

export async function list(req: Request, res: Response) {
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const customers = await customerService.listCustomers(search);
  res.json(customers);
}

export async function getOne(req: Request, res: Response) {
  const customer = await customerService.getCustomer(param(req, "id"));
  res.json(customer);
}

export async function create(req: Request, res: Response) {
  const customer = await customerService.createCustomer(req.body);
  res.status(201).json(customer);
}

export async function update(req: Request, res: Response) {
  const customer = await customerService.updateCustomer(param(req, "id"), req.body);
  res.json(customer);
}

export async function remove(req: Request, res: Response) {
  await customerService.deleteCustomer(param(req, "id"));
  res.status(204).send();
}
