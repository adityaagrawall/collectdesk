import { useState } from "react";
import { Link } from "react-router-dom";
import { rupees, type PriorityEntry } from "../api.ts";
import { whatsappLink } from "../lib/util.ts";
import { FollowupDialog } from "./forms.tsx";
import { Badge } from "./ui.tsx";

const LEVEL = { high: "Urgent", medium: "Soon", low: "Routine" };

export default function CallCard({ entry, rank, onSaved }: { entry: PriorityEntry; rank: number; onSaved: () => void }) {
  const [logging, setLogging] = useState(false);
  const penalty = entry.score - entry.ageWeighted;

  return (
    <article className={`card call call-${entry.waiting ? "waiting" : entry.level}`}>
      <span className="rank">{rank}</span>
      <div className="call-main">
        <div className="call-title">
          <Link to={`/customers/${entry.customerId}`}>{entry.customerName}</Link>
          {entry.waiting ? <Badge tone="info">Waiting on promise</Badge> : <Badge tone={entry.level}>{LEVEL[entry.level]}</Badge>}
        </div>
        <p>{entry.reason}</p>
        <details>
          <summary>How this was ranked</summary>
          Overdue {rupees(entry.overdueBalance)}, weighted by age to {rupees(entry.ageWeighted)}
          {penalty > 0 && <>, plus {rupees(penalty)} for the broken promise</>}. Score {(entry.score / 100).toLocaleString("en-IN")}.
        </details>
      </div>
      <div className="call-side">
        <strong>{rupees(entry.overdueBalance)}</strong>
        <div className="actions">
          <a className="button" href={`tel:${entry.phone}`}>
            Call
          </a>
          <a className="button whatsapp" href={whatsappLink(entry)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          <button onClick={() => setLogging(true)}>Log call</button>
        </div>
      </div>
      {logging && (
        <FollowupDialog customerId={entry.customerId} name={entry.customerName} onClose={() => setLogging(false)} onSaved={onSaved} />
      )}
    </article>
  );
}
