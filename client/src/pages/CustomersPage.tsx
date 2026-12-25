import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, toPaise, rupees, type Customer } from "../api.ts";
import { Loading, ErrorState, EmptyState } from "../components/AsyncState.tsx";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function load(q: string) {
    api
      .listCustomers(q || undefined)
      .then(setCustomers)
      .catch((err) => setError(err.message ?? "Failed to load customers"));
  }

  useEffect(() => {
    const handle = setTimeout(() => load(search), 250);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const formElement = e.currentTarget;
    const form = new FormData(formElement);
    setSaving(true);
    try {
      await api.createCustomer({
        name: String(form.get("name") ?? ""),
        phone: String(form.get("phone") ?? ""),
        area: String(form.get("area") ?? ""),
        creditLimit: toPaise(Number(form.get("creditLimit") ?? 0)),
      });
      setShowForm(false);
      formElement.reset();
      load(search);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to create customer");
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    if (!customers || customers.length === 0) return;
    const header = "Name,Phone,Area,Credit limit (INR)\n";
    const rows = customers
      .map((c) => [asText(c.name), c.phone, asText(c.area), (c.creditLimit / 100).toFixed(2)].map(csvCell).join(","))
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "customers.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section>
      <div className="page-header">
        <h1>Customers</h1>
        <div className="actions">
          <button onClick={exportCsv} disabled={!customers || customers.length === 0}>
            Export CSV
          </button>
          <button className="primary" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : "Add customer"}
          </button>
        </div>
      </div>

      {showForm && (
        <form className="card form" onSubmit={handleCreate}>
          <label>
            Name
            <input name="name" required />
          </label>
          <label>
            Phone
            <input name="phone" required />
          </label>
          <label>
            Area
            <input name="area" required />
          </label>
          <label>
            Credit limit (₹)
            <input name="creditLimit" type="number" min="0" step="0.01" required />
          </label>
          {formError && <ErrorState message={formError} />}
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "Saving…" : "Save customer"}
          </button>
        </form>
      )}

      <input
        className="search"
        placeholder="Search by name or phone"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {error && <ErrorState message={error} />}
      {!error && customers === null && <Loading label="Loading customers…" />}
      {!error && customers !== null && customers.length === 0 && (
        <EmptyState message={search ? "No customers match that search." : "No customers yet."} />
      )}
      {customers && customers.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Area</th>
              <th>Credit limit</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c._id}>
                <td>
                  <Link to={`/customers/${c._id}`}>{c.name}</Link>
                </td>
                <td>{c.phone}</td>
                <td>{c.area}</td>
                <td>{rupees(c.creditLimit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// stop spreadsheet apps from running typed text as a formula
function asText(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

function csvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
