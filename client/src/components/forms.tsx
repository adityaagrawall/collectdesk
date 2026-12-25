import { useState } from "react";
import { api, rupees, toPaise, type Customer, type Invoice, type PaymentMode } from "../api.ts";
import { today } from "../lib/util.ts";
import { FormDialog, useToast } from "./ui.tsx";

interface DialogProps {
  onClose: () => void;
  onSaved: () => void;
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

export function CustomerDialog({ customer, onClose, onSaved }: DialogProps & { customer?: Customer }) {
  const toast = useToast();
  return (
    <FormDialog
      title={customer ? "Edit customer" : "Add customer"}
      submitLabel="Save customer"
      onClose={onClose}
      onSubmit={async (form) => {
        const input = {
          name: text(form, "name"),
          phone: text(form, "phone"),
          area: text(form, "area"),
          creditLimit: toPaise(Number(form.get("creditLimit"))),
        };
        if (customer) await api.updateCustomer(customer._id, input);
        else await api.createCustomer(input);
        toast("Customer saved");
        onSaved();
      }}
    >
      <label>
        Shop name
        <input name="name" required defaultValue={customer?.name} autoFocus />
      </label>
      <label>
        Phone
        <input name="phone" type="tel" required minLength={5} defaultValue={customer?.phone} />
      </label>
      <label>
        Area
        <input name="area" required defaultValue={customer?.area} />
      </label>
      <label>
        Credit limit (₹, 0 for none)
        <input name="creditLimit" type="number" min="0" step="0.01" required defaultValue={(customer?.creditLimit ?? 0) / 100} />
      </label>
    </FormDialog>
  );
}

export function InvoiceDialog({ customerId, onClose, onSaved }: DialogProps & { customerId: string }) {
  const toast = useToast();
  const [overLimit, setOverLimit] = useState(false);
  return (
    <FormDialog
      title="Add invoice"
      submitLabel="Save invoice"
      onClose={onClose}
      onSubmit={async (form) => {
        try {
          await api.createInvoice({
            customerId,
            number: text(form, "number"),
            amount: toPaise(Number(form.get("amount"))),
            dueDate: text(form, "dueDate"),
            allowOverLimit: form.get("allowOverLimit") === "on",
          });
        } catch (err) {
          if (err instanceof Error && err.message.includes("credit limit")) setOverLimit(true);
          throw err;
        }
        toast("Invoice added");
        onSaved();
      }}
    >
      <label>
        Invoice number
        <input name="number" required autoFocus />
      </label>
      <label>
        Amount (₹)
        <input name="amount" type="number" min="0.01" step="0.01" required />
      </label>
      <label>
        Due date
        <input name="dueDate" type="date" required />
      </label>
      {overLimit && (
        <label className="check">
          <input name="allowOverLimit" type="checkbox" /> Give credit anyway
        </label>
      )}
    </FormDialog>
  );
}

export function PaymentDialog({ invoice, onClose, onSaved }: DialogProps & { invoice: Invoice }) {
  const toast = useToast();
  return (
    <FormDialog
      title={`Payment for ${invoice.number}`}
      submitLabel="Record payment"
      onClose={onClose}
      onSubmit={async (form) => {
        const amount = toPaise(Number(form.get("amount")));
        await api.addPayment(invoice._id, amount, text(form, "mode") as PaymentMode);
        toast(`${rupees(amount)} recorded`);
        onSaved();
      }}
    >
      <p className="muted">{rupees(invoice.balance)} still to pay</p>
      <label>
        Amount (₹)
        <input name="amount" type="number" min="0.01" step="0.01" required defaultValue={invoice.balance / 100} autoFocus />
      </label>
      <label>
        Paid by
        <select name="mode" defaultValue="upi">
          <option value="upi">UPI</option>
          <option value="cash">Cash</option>
          <option value="bank">Bank transfer</option>
          <option value="cheque">Cheque</option>
        </select>
      </label>
    </FormDialog>
  );
}

export function FollowupDialog({ customerId, name, onClose, onSaved }: DialogProps & { customerId: string; name: string }) {
  const toast = useToast();
  return (
    <FormDialog
      title={`Log a call with ${name}`}
      submitLabel="Save follow-up"
      onClose={onClose}
      onSubmit={async (form) => {
        const amount = Number(form.get("promisedAmount"));
        await api.createFollowup(customerId, {
          note: text(form, "note"),
          promisedDate: text(form, "promisedDate"),
          promisedAmount: amount > 0 ? toPaise(amount) : undefined,
        });
        toast("Follow-up saved");
        onSaved();
      }}
    >
      <label>
        What did they say?
        <input name="note" required autoFocus />
      </label>
      <label>
        Promised payment date
        <input name="promisedDate" type="date" min={today()} required />
      </label>
      <label>
        Promised amount (₹, optional)
        <input name="promisedAmount" type="number" min="0.01" step="0.01" />
      </label>
    </FormDialog>
  );
}
