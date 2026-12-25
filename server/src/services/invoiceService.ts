import { Invoice, deriveStatus } from "../models/Invoice.js";
import { Customer } from "../models/Customer.js";
import { formatRupees } from "./money.js";
import { AppError } from "../middleware/errors.js";
import type { CreateInvoiceInput, CreatePaymentInput } from "../validators/invoice.js";

export async function listInvoices(customerId?: string) {
  const filter = customerId ? { customerId } : {};
  const invoices = await Invoice.find(filter).sort({ dueDate: 1 }).lean();
  return invoices.map((invoice) => ({ ...invoice, status: deriveStatus(invoice) }));
}

export async function getInvoice(id: string) {
  const invoice = await Invoice.findById(id).lean();
  if (!invoice) throw new AppError(404, "Invoice not found");
  return { ...invoice, status: deriveStatus(invoice) };
}

export async function createInvoice(input: CreateInvoiceInput) {
  const customer = await Customer.findById(input.customerId);
  if (!customer) throw new AppError(404, "Customer not found");

  const existing = await Invoice.findOne({ number: input.number });
  if (existing) throw new AppError(409, "An invoice with this number already exists");

  // a credit limit of 0 means no limit has been set
  if (customer.creditLimit > 0 && !input.allowOverLimit) {
    const open = await Invoice.find({ customerId: customer._id, balance: { $gt: 0 } }).lean();
    const owed = open.reduce((sum, i) => sum + i.balance, 0);
    if (owed + input.amount > customer.creditLimit) {
      throw new AppError(
        409,
        `This takes ${customer.name} over their credit limit by ${formatRupees(owed + input.amount - customer.creditLimit)}`
      );
    }
  }

  return Invoice.create({
    customerId: input.customerId,
    number: input.number,
    amount: input.amount,
    balance: input.amount,
    dueDate: input.dueDate,
    payments: [],
  });
}

/**
 * Rejects overpayment atomically: the update only applies when the
 * invoice's current balance (as of the write, not the earlier read) still
 * covers the payment, so two concurrent payments cannot both succeed.
 */
export async function addPayment(invoiceId: string, input: CreatePaymentInput) {
  const paidAt = input.paidAt ?? new Date();
  const updated = await Invoice.findOneAndUpdate(
    { _id: invoiceId, balance: { $gte: input.amount } },
    {
      $inc: { balance: -input.amount },
      $push: { payments: { amount: input.amount, paidAt, mode: input.mode ?? "cash" } },
    },
    { new: true }
  );

  if (updated) return { ...updated.toObject(), status: deriveStatus(updated) };

  const invoice = await Invoice.findById(invoiceId).lean();
  if (!invoice) throw new AppError(404, "Invoice not found");
  throw new AppError(400, `Payment of ${formatRupees(input.amount)} exceeds the remaining balance of ${formatRupees(invoice.balance)}`);
}

export async function deleteInvoice(id: string) {
  // one conditional delete, so a payment arriving at the same moment cannot be lost
  const deleted = await Invoice.findOneAndDelete({ _id: id, payments: { $size: 0 } });
  if (deleted) return;
  if (!(await Invoice.exists({ _id: id }))) throw new AppError(404, "Invoice not found");
  throw new AppError(409, "Cannot delete an invoice that already has payments recorded");
}
