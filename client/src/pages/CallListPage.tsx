import { useState } from "react";
import { api, rupees } from "../api.ts";
import CallCard from "../components/CallCard.tsx";
import { EmptyState, ErrorState, Loading } from "../components/ui.tsx";
import { useLoad } from "../lib/util.ts";

export default function CallListPage() {
  const { data, error, reload } = useLoad(api.getPriorities);
  const [area, setArea] = useState("All areas");
  if (error) return <ErrorState message={error} />;
  if (!data) return <Loading />;

  const areas = ["All areas", ...new Set(data.map((e) => e.area))];
  const shown = data.filter((e) => area === "All areas" || e.area === area);
  const toCall = shown.filter((e) => !e.waiting);

  return (
    <>
      <header className="page-header">
        <div>
          <h1>Call today</h1>
          <p className="muted">
            {toCall.length} to call · {rupees(toCall.reduce((sum, e) => sum + e.overdueBalance, 0))} overdue
          </p>
        </div>
        <label className="inline">
          Plan a route
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
      </header>
      {shown.length === 0 && <EmptyState title="Nobody is overdue" hint="New overdue invoices will show up here." />}
      {shown.map((entry, i) => (
        <CallCard key={entry.customerId} entry={entry} rank={i + 1} onSaved={reload} />
      ))}
    </>
  );
}
