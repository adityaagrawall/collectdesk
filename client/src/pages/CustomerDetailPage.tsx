import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, rupees, type Invoice } from "../api.ts";
import { CustomerDialog, FollowupDialog, InvoiceDialog, PaymentDialog } from "../components/forms.tsx";
import { Badge, EmptyState, ErrorState, Loading, Stat, useToast } from "../components/ui.tsx";
import { shortDate, useLoad, whatsappLink } from "../lib/util.ts";

const PROMISE = { kept: ["good", "Kept"], broken: ["high", "Broken"], pending: ["info", "Pending"] } as const;
const STATUS = { open: "info", partial: "medium", paid: "good", overdue: "high" } as const;

export default function CustomerDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [dialog, setDialog] = useState<"edit" | "invoice" | "followup" | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const { data, error, reload } = useLoad(
    () => Promise.all([api.getCustomer(id), api.listInvoices(id), api.listFollowups(id)]),
    id
  );

  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;
  const [customer, invoices, followups] = data;

  const outstanding = invoices.reduce((sum, i) => sum + i.balance, 0);
  const overdue = invoices.filter((i) => i.status === "overdue").reduce((sum, i) => sum + i.balance, 0);
  const available = customer.creditLimit - outstanding;
  const payments = invoices
    .flatMap((i) => i.payments.map((p) => ({ ...p, invoice: i.number })))
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const close = () => setDialog(null);

  async function remove(action: () => Promise<void>, question: string, after: () => void) {
    if (!confirm(question)) return;
    try {
      await action();
      after();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete");
    }
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1>{customer.name}</h1>
          <p className="muted">
            {customer.area} · {customer.phone}
          </p>
        </div>
        <div className="actions">
          {overdue > 0 && (
            <a
              className="button whatsapp"
              href={whatsappLink({ phone: customer.phone, customerName: customer.name, overdueBalance: overdue })}
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp reminder
            </a>
          )}
          <button onClick={() => setDialog("edit")}>Edit</button>
          <button
            className="danger"
            onClick={() =>
              remove(() => api.deleteCustomer(id), `Delete ${customer.name} and their history?`, () => navigate("/customers"))
            }
          >
            Delete
          </button>
        </div>
      </header>

      <div className="stats">
        <Stat label="Outstanding" value={rupees(outstanding)} />
        <Stat label="Overdue" value={rupees(overdue)} tone={overdue ? "bad" : undefined} />
        <Stat
          label="Credit available"
          value={customer.creditLimit ? rupees(Math.max(available, 0)) : "No limit"}
          note={customer.creditLimit ? `Limit ${rupees(customer.creditLimit)}` : undefined}
          tone={customer.creditLimit && available < 0 ? "bad" : undefined}
        />
      </div>

      <section className="card">
        <div className="section-title">
          <h2>Invoices</h2>
          <button className="primary" onClick={() => setDialog("invoice")}>
            Add invoice
          </button>
        </div>
        {invoices.length === 0 ? (
          <EmptyState title="No invoices yet" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Due</th>
                  <th className="num">Amount</th>
                  <th className="num">Balance</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv._id}>
                    <td>{inv.number}</td>
                    <td>{shortDate(inv.dueDate)}</td>
                    <td className="num">{rupees(inv.amount)}</td>
                    <td className="num">{rupees(inv.balance)}</td>
                    <td>
                      <Badge tone={STATUS[inv.status]}>{inv.status}</Badge>
                    </td>
                    <td className="num">
                      {inv.balance > 0 && <button onClick={() => setPaying(inv)}>Record payment</button>}{" "}
                      {inv.payments.length === 0 && (
                        <button
                          className="danger"
                          onClick={() => remove(() => api.deleteInvoice(inv._id), `Delete ${inv.number}?`, reload)}
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="section-title">
            <h2>Calls and promises</h2>
            <button onClick={() => setDialog("followup")}>Log call</button>
          </div>
          {followups.length === 0 && <EmptyState title="No calls logged yet" />}
          <ul className="feed">
            {followups.map((f) => (
              <li key={f._id}>
                <div>
                  {f.note}
                  <span className="muted">
                    Logged {shortDate(f.createdAt)} · promised {f.promisedAmount ? `${rupees(f.promisedAmount)} ` : ""}by{" "}
                    {shortDate(f.promisedDate)}
                  </span>
                </div>
                <Badge tone={PROMISE[f.status][0]}>{PROMISE[f.status][1]}</Badge>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <div className="section-title">
            <h2>Payment history</h2>
          </div>
          {payments.length === 0 && <EmptyState title="No payments yet" />}
          <ul className="feed">
            {payments.map((p) => (
              <li key={p._id}>
                <div>
                  {p.invoice}
                  <span className="muted">
                    {(p.mode ?? "cash").toUpperCase()} · {shortDate(p.paidAt)}
                  </span>
                </div>
                <strong className="good">+{rupees(p.amount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {dialog === "edit" && <CustomerDialog customer={customer} onClose={close} onSaved={reload} />}
      {dialog === "invoice" && <InvoiceDialog customerId={id} onClose={close} onSaved={reload} />}
      {dialog === "followup" && <FollowupDialog customerId={id} name={customer.name} onClose={close} onSaved={reload} />}
      {paying && <PaymentDialog invoice={paying} onClose={() => setPaying(null)} onSaved={reload} />}
    </>
  );
}
