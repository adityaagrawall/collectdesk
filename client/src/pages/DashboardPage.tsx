import { Link } from "react-router-dom";
import { api, rupees, type Dashboard } from "../api.ts";
import CallCard from "../components/CallCard.tsx";
import { EmptyState, ErrorState, Loading, Stat } from "../components/ui.tsx";
import { shortDate, useLoad } from "../lib/util.ts";

const BUCKETS: [keyof Dashboard["ageing"], string][] = [
  ["notDue", "Not due yet"],
  ["days1to30", "1–30 days"],
  ["days31to60", "31–60 days"],
  ["over60", "Over 60 days"],
];

export default function DashboardPage() {
  const { data, error, reload } = useLoad(api.getDashboard);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  const peak = Math.max(...data.monthly.map((m) => m.amount), 1);
  const share = data.outstanding ? Math.round((data.overdue / data.outstanding) * 100) : 0;

  return (
    <>
      <header className="page-header">
        <div>
          <h1>Overview</h1>
          <p className="muted">Where your money is, and who to chase first.</p>
        </div>
      </header>

      <div className="stats">
        <Stat label="Outstanding" value={rupees(data.outstanding)} note={`${rupees(data.dueNext7Days)} falls due this week`} />
        <Stat label="Overdue" value={rupees(data.overdue)} note={`${share}% of outstanding`} tone="bad" />
        <Stat label="Collected, last 30 days" value={rupees(data.collectedLast30Days)} tone="good" />
        <Stat label="Broken promises" value={String(data.brokenPromises)} note={`${data.customersOverdue} customers overdue`} />
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>Ageing of outstanding money</h2>
          <div className="stack-bar">
            {BUCKETS.map(([key]) => (
              <span key={key} className={`seg-${key}`} style={{ flexGrow: data.ageing[key] }} />
            ))}
          </div>
          <ul className="legend">
            {BUCKETS.map(([key, label]) => (
              <li key={key}>
                <i className={`seg-${key}`} />
                {label}
                <strong>{rupees(data.ageing[key])}</strong>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>Collections by month</h2>
          <div className="columns">
            {data.monthly.map((m) => (
              <div key={m.month} title={`${m.month}: ${rupees(m.amount)}`}>
                <span className="muted">{m.amount ? `${Math.round(m.amount / 100000)}k` : ""}</span>
                <b style={{ height: `${(m.amount / peak) * 100}%` }} />
                <span>{m.month}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid-2 wide-left">
        <section>
          <div className="section-title">
            <h2>Call first</h2>
            <Link to="/calls">See full list</Link>
          </div>
          {data.callFirst.length === 0 && <EmptyState title="Nobody needs a call right now" />}
          {data.callFirst.map((entry, i) => (
            <CallCard key={entry.customerId} entry={entry} rank={i + 1} onSaved={reload} />
          ))}
        </section>

        <section>
          <div className="section-title">
            <h2>Recent payments</h2>
          </div>
          <ul className="card feed">
            {data.recentPayments.map((p) => (
              <li key={p.id}>
                <div>
                  <Link to={`/customers/${p.customerId}`}>{p.customerName}</Link>
                  <span className="muted">
                    {p.invoiceNumber} · {p.mode.toUpperCase()} · {shortDate(p.paidAt)}
                  </span>
                </div>
                <strong className="good">+{rupees(p.amount)}</strong>
              </li>
            ))}
            {data.recentPayments.length === 0 && <li className="muted">No payments yet</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
