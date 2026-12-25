import { useCallback, useEffect, useState } from "react";
import { rupees, type PriorityEntry } from "../api.ts";

export function shortDate(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** A ready-to-edit WhatsApp message. Opening the link never sends anything by itself. */
export function whatsappLink(entry: Pick<PriorityEntry, "phone" | "customerName" | "overdueBalance">): string {
  const digits = entry.phone.replace(/\D/g, "");
  const number = digits.length === 10 ? `91${digits}` : digits;
  const text = `Namaste ${entry.customerName}, a gentle reminder that ${rupees(entry.overdueBalance)} is overdue on your account. Could you let us know when you can pay? Thank you.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** Loads data, and reloads it on demand or when the key changes. */
export function useLoad<T>(load: () => Promise<T>, key = "") {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      })
      .catch((err: Error) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
    // the loader is recreated every render; key and version decide when to refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  return { data, error, reload: useCallback(() => setVersion((v) => v + 1), []) };
}
