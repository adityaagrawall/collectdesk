import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, rupees, toPaise, type Customer, type Followup, type Invoice } from "../api.ts";
import { Loading, ErrorState, EmptyState } from "../components/AsyncState.tsx";
import StatusBadge from "../components/StatusBadge.tsx";

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [followups, setFollowups] = useState<Followup[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function reload() {
    if (!id) return;
    api.getCustomer(id).then(setCustomer).catch((err) => setError(err.message));
    api.listInvoices(id).then(setInvoices).catch((err) => setError(err.message));
    api.listFollowups(id).then(setFollowups).catch((err) => setError(err.message));
  }

  useEffect(reload, [id]);

  if (!id) return <ErrorState message="Missing customer id" />;
  if (error) return <ErrorState message={error} />;
  if (!customer) return <Loading label="Loading customer…" />;

  async function handleDeleteCustomer() {
    if (!id) return;
    if (!confirm(`Delete ${customer!.name}? This cannot be undone.`)) return;
    try {
      await api.deleteCustomer(id);
      navigate("/customers");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete customer");
    }
  }

  return (
    <section>
      <div className="page-header">
        <h1>{customer.name}</h1>
        <button onClick={handleDeleteCustomer}>Delete customer</button>
      </div>
      <p className="subtitle">
        {customer.phone} · {customer.area} · Credit limit {rupees(customer.creditLimit)}
      </p>

      <InvoicesPanel customerId={id} invoices={invoices} onChange={reload} />
      <FollowupsPanel customerId={id} followups={followups} onChange={reload} />
    </section>
  );
}

function InvoicesPanel({
  customerId,
  invoices,
  onChange,
}: {
  customerId: string;
  invoices: Invoice[] | null;
  onChange: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [paymentDrafts, setPaymentDrafts] = useState<Record<string, string>>({});
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [payingId, setPayingId] = useState<string | null>(null);

  async function handleCreateInvoice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    setSaving(true);
    try {
      await api.createInvoice({
        customerId,
        number: String(form.get("number") ?? ""),
        amount: toPaise(Number(form.get("amount") ?? 0)),
        dueDate: String(form.get("dueDate") ?? ""),
      });
      setShowForm(false);
      formElement.reset();
      onChange();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create invoice");
    } finally {
      setSaving(false);
    }
  }

  async function handlePay(invoiceId: string) {
    const draft = paymentDrafts[invoiceId];
    const amount = toPaise(Number(draft ?? 0));
    setRowError((prev) => ({ ...prev, [invoiceId]: "" }));
    if (!amount || amount <= 0) {
      setRowError((prev) => ({ ...prev, [invoiceId]: "Enter an amount greater than 0" }));
      return;
    }
    setPayingId(invoiceId);
    try {
      await api.addPayment(invoiceId, amount);
      setPaymentDrafts((prev) => ({ ...prev, [invoiceId]: "" }));
      onChange();
    } catch (err) {
      setRowError((prev) => ({
        ...prev,
        [invoiceId]: err instanceof Error ? err.message : "Payment failed",
      }));
    } finally {
      setPayingId(null);
    }
  }

  async function handleDeleteInvoice(invoiceId: string) {
    if (!confirm("Delete this invoice?")) return;
    try {
      await api.deleteInvoice(invoiceId);
      onChange();
    } catch (err) {
      setRowError((prev) => ({
        ...prev,
        [invoiceId]: err instanceof Error ? err.message : "Failed to delete invoice",
      }));
    }
  }

  return (
    <div className="card">
      <div className="page-header">
        <h2>Invoices</h2>
        <button className="primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Cancel" : "Add invoice"}
        </button>
      </div>

      {showForm && (
        <form className="form" onSubmit={handleCreateInvoice}>
          <label>
            Invoice number
            <input name="number" required />
          </label>
          <label>
            Amount (₹)
            <input name="amount" type="number" min="0.01" step="0.01" required />
          </label>
          <label>
            Due date
            <input name="dueDate" type="date" required />
          </label>
          {formError && <ErrorState message={formError} />}
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "Saving…" : "Save invoice"}
          </button>
        </form>
      )}

      {invoices === null && <Loading label="Loading invoices…" />}
      {invoices !== null && invoices.length === 0 && <EmptyState message="No invoices yet." />}
      {invoices && invoices.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Number</th>
              <th>Amount</th>
              <th>Balance</th>
              <th>Due</th>
              <th>Status</th>
              <th>Record payment</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv._id}>
                <td>{inv.number}</td>
                <td>{rupees(inv.amount)}</td>
                <td>{rupees(inv.balance)}</td>
                <td>{new Date(inv.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                <td>
                  <StatusBadge status={inv.status} />
                </td>
                <td>
                  {inv.balance > 0 ? (
                    <div className="inline-form">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        placeholder="₹ amount"
                        value={paymentDrafts[inv._id] ?? ""}
                        onChange={(e) =>
                          setPaymentDrafts((prev) => ({ ...prev, [inv._id]: e.target.value }))
                        }
                      />
                      <button onClick={() => handlePay(inv._id)} disabled={payingId !== null}>
                        {payingId === inv._id ? "Saving…" : "Pay"}
                      </button>
                    </div>
                  ) : (
                    <span className="muted">Paid in full</span>
                  )}
                  {rowError[inv._id] && <p className="state state-error">{rowError[inv._id]}</p>}
                </td>
                <td>
                  {inv.payments.length === 0 && (
                    <button onClick={() => handleDeleteInvoice(inv._id)}>Delete</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function FollowupsPanel({
  customerId,
  followups,
  onChange,
}: {
  customerId: string;
  followups: Followup[] | null;
  onChange: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    setSaving(true);
    try {
      await api.createFollowup(customerId, {
        note: String(form.get("note") ?? ""),
        promisedDate: String(form.get("promisedDate") ?? ""),
      });
      setShowForm(false);
      formElement.reset();
      onChange();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to log follow-up");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="page-header">
        <h2>Follow-ups</h2>
        <button className="primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Cancel" : "Log follow-up"}
        </button>
      </div>

      {showForm && (
        <form className="form" onSubmit={handleCreate}>
          <label>
            Note
            <input name="note" required />
          </label>
          <label>
            Promised payment date
            <input name="promisedDate" type="date" required />
          </label>
          {formError && <ErrorState message={formError} />}
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "Saving…" : "Save follow-up"}
          </button>
        </form>
      )}

      {followups === null && <Loading label="Loading follow-ups…" />}
      {followups !== null && followups.length === 0 && <EmptyState message="No follow-ups logged yet." />}
      {followups && followups.length > 0 && (
        <ul className="list">
          {followups.map((f) => (
            <li key={f._id}>
              <strong>{new Date(f.promisedDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</strong> — {f.note}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
