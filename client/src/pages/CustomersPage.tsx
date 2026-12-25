import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, rupees, type Customer } from "../api.ts";
import { CustomerDialog } from "../components/forms.tsx";
import { Avatar, Badge, EmptyState, ErrorState, Loading } from "../components/ui.tsx";
import { useLoad } from "../lib/util.ts";

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const { data, error, reload } = useLoad(() => api.listCustomers(query || undefined), query);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <>
      <header className="page-header">
        <div>
          <h1>Customers</h1>
          <p className="muted">{data ? `${data.length} shown` : " "}</p>
        </div>
        <div className="actions">
          <button onClick={() => data && exportCsv(data)} disabled={!data?.length}>
            Export CSV
          </button>
          <button className="primary" onClick={() => setAdding(true)}>
            Add customer
          </button>
        </div>
      </header>

      <input
        className="search"
        aria-label="Search customers"
        placeholder="Search by name or phone"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {error && <ErrorState message={error} />}
      {!data && !error && <Loading />}
      {data?.length === 0 && <EmptyState title={query ? "No customers match that search" : "No customers yet"} />}
      {data && data.length > 0 && (
        <ul className="card rows">
          {data.map((c) => {
            const used = c.creditLimit ? (c.outstanding ?? 0) / c.creditLimit : 0;
            return (
              <li key={c._id}>
                <Avatar name={c.name} />
                <div className="grow">
                  <Link to={`/customers/${c._id}`}>{c.name}</Link>
                  <span className="muted">
                    {c.area} · {c.phone}
                  </span>
                </div>
                <div className="credit">
                  {c.creditLimit > 0 && (
                    <>
                      <progress max={1} value={Math.min(used, 1)} className={used > 1 ? "over" : ""} />
                      <span className="muted">{Math.round(used * 100)}% of limit</span>
                    </>
                  )}
                </div>
                <div className="amount">
                  <strong>{rupees(c.outstanding ?? 0)}</strong>
                  {c.overdue ? <Badge tone="high">{rupees(c.overdue)} overdue</Badge> : <Badge tone="good">On time</Badge>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {adding && <CustomerDialog onClose={() => setAdding(false)} onSaved={reload} />}
    </>
  );
}

function exportCsv(customers: Customer[]) {
  // the leading quote stops spreadsheet apps running typed text as a formula
  const safe = (v: string) => (/^[=+\-@]/.test(v) ? `'${v}` : v);
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = customers.map((c) =>
    [safe(c.name), safe(c.phone), safe(c.area), (c.creditLimit / 100).toFixed(2), ((c.outstanding ?? 0) / 100).toFixed(2), ((c.overdue ?? 0) / 100).toFixed(2)]
      .map(cell)
      .join(",")
  );
  const csv = ["Name,Phone,Area,Credit limit,Outstanding,Overdue", ...rows].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "customers.csv";
  link.click();
  URL.revokeObjectURL(url);
}
