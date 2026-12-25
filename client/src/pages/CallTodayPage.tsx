import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, rupees, type PriorityEntry } from "../api.ts";
import { Loading, ErrorState, EmptyState } from "../components/AsyncState.tsx";

export default function CallTodayPage() {
  const [entries, setEntries] = useState<PriorityEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getPriorities()
      .then((data) => {
        if (!cancelled) setEntries(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message ?? "Failed to load the call list");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section>
      <h1>Call today</h1>
      <p className="subtitle">Ranked by overdue balance, how long it's overdue, and missed promises.</p>

      {error && <ErrorState message={error} />}
      {!error && entries === null && <Loading label="Loading the call list…" />}
      {!error && entries !== null && entries.length === 0 && (
        <EmptyState message="Nobody is overdue right now." />
      )}
      {entries && entries.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Customer</th>
              <th>Phone</th>
              <th>Overdue balance</th>
              <th>Days overdue</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, index) => (
              <tr key={entry.customerId} className={entry.missedPromise ? "row-flagged" : ""}>
                <td>{index + 1}</td>
                <td>
                  <Link to={`/customers/${entry.customerId}`}>{entry.customerName}</Link>
                </td>
                <td>{entry.phone}</td>
                <td>{rupees(entry.overdueBalance)}</td>
                <td>{entry.maxDaysOverdue}</td>
                <td className="reason">{entry.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
