import { Customer } from "../models/Customer.js";
import { Invoice } from "../models/Invoice.js";
import { Followup } from "../models/Followup.js";
import { daysOverdueOf } from "./ranking.js";
import { AppError } from "../middleware/errors.js";
import type { CreateCustomerInput, UpdateCustomerInput } from "../validators/customer.js";

export async function listCustomers(search?: string) {
  const filter = search
    ? { $or: [{ name: new RegExp(escapeRegex(search), "i") }, { phone: phonePattern(search) }] }
    : {};
  const customers = await Customer.find(filter).sort({ name: 1 }).lean();
  const open = await Invoice.find({ customerId: { $in: customers.map((c) => c._id) }, balance: { $gt: 0 } }).lean();
  return customers.map((customer) => {
    const own = open.filter((i) => i.customerId.equals(customer._id));
    return {
      ...customer,
      outstanding: own.reduce((sum, i) => sum + i.balance, 0),
      overdue: own.filter((i) => daysOverdueOf(i.dueDate) > 0).reduce((sum, i) => sum + i.balance, 0),
    };
  });
}

export async function getCustomer(id: string) {
  const customer = await Customer.findById(id).lean();
  if (!customer) throw new AppError(404, "Customer not found");
  return customer;
}

export async function createCustomer(input: CreateCustomerInput) {
  return Customer.create(input);
}

export async function updateCustomer(id: string, input: UpdateCustomerInput) {
  const customer = await Customer.findByIdAndUpdate(id, input, { new: true, runValidators: true });
  if (!customer) throw new AppError(404, "Customer not found");
  return customer;
}

export async function deleteCustomer(id: string) {
  const owed = await Invoice.exists({ customerId: id, balance: { $gt: 0 } });
  if (owed) throw new AppError(409, "Cannot delete a customer who still owes money");
  const customer = await Customer.findByIdAndDelete(id);
  if (!customer) throw new AppError(404, "Customer not found");
  await Promise.all([Invoice.deleteMany({ customerId: id }), Followup.deleteMany({ customerId: id })]);
}

/** Matches a phone number however it is spaced or dashed, in the search or as saved. */
function phonePattern(search: string): RegExp {
  // a search of only spaces or dashes is kept as typed, since an empty pattern matches everyone
  const chars = search.replace(/[\s-]/g, "") || search;
  return new RegExp([...chars].map(escapeRegex).join("[\\s-]*"), "i");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
