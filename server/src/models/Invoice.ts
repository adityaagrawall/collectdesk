import { Schema, model, Types } from "mongoose";
import { daysOverdueOf } from "../services/ranking.js";

export const PAYMENT_MODES = ["cash", "upi", "bank", "cheque"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export interface PaymentSub {
  _id: Types.ObjectId;
  amount: number;
  paidAt: Date;
  mode: PaymentMode;
}

export type InvoiceStatus = "open" | "partial" | "paid" | "overdue";

export interface InvoiceDoc {
  _id: Types.ObjectId;
  customerId: Types.ObjectId;
  number: string;
  amount: number;
  balance: number;
  dueDate: Date;
  payments: PaymentSub[];
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<PaymentSub>(
  {
    amount: { type: Number, required: true, min: 1 },
    paidAt: { type: Date, required: true, default: () => new Date() },
    mode: { type: String, enum: PAYMENT_MODES, default: "cash" },
  },
  { _id: true }
);

const invoiceSchema = new Schema<InvoiceDoc>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    number: { type: String, required: true, unique: true, trim: true },
    amount: { type: Number, required: true, min: 1 },
    balance: { type: Number, required: true, min: 0 },
    dueDate: { type: Date, required: true },
    payments: { type: [paymentSchema], default: [] },
  },
  { timestamps: true }
);

export function deriveStatus(invoice: Pick<InvoiceDoc, "amount" | "balance" | "dueDate">): InvoiceStatus {
  if (invoice.balance <= 0) return "paid";
  const isOverdue = daysOverdueOf(invoice.dueDate) > 0;
  if (isOverdue) return "overdue";
  if (invoice.balance < invoice.amount) return "partial";
  return "open";
}

export const Invoice = model<InvoiceDoc>("Invoice", invoiceSchema);
