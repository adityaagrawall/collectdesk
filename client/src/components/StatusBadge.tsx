import type { InvoiceStatus } from "../api.ts";

export default function StatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}
