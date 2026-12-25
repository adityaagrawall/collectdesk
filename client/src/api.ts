export interface Customer {
  _id: string;
  name: string;
  phone: string;
  area: string;
  creditLimit: number;
}

export type InvoiceStatus = "open" | "partial" | "paid" | "overdue";

export interface Payment {
  _id: string;
  amount: number;
  paidAt: string;
}

export interface Invoice {
  _id: string;
  customerId: string;
  number: string;
  amount: number;
  balance: number;
  dueDate: string;
  payments: Payment[];
  status: InvoiceStatus;
}

export interface Followup {
  _id: string;
  customerId: string;
  note: string;
  promisedDate: string;
  createdAt: string;
}

export interface PriorityEntry {
  customerId: string;
  customerName: string;
  phone: string;
  score: number;
  overdueBalance: number;
  maxDaysOverdue: number;
  invoiceCount: number;
  missedPromise: boolean;
  promisedDate: string | null;
  reason: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, body.message ?? `Request failed with status ${res.status}`);
  }
  return body as T;
}

export const api = {
  listCustomers: (search?: string) =>
    request<Customer[]>(`/customers${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  getCustomer: (id: string) => request<Customer>(`/customers/${id}`),
  createCustomer: (input: Omit<Customer, "_id">) =>
    request<Customer>("/customers", { method: "POST", body: JSON.stringify(input) }),
  updateCustomer: (id: string, input: Partial<Omit<Customer, "_id">>) =>
    request<Customer>(`/customers/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteCustomer: (id: string) => request<void>(`/customers/${id}`, { method: "DELETE" }),

  listInvoices: (customerId?: string) =>
    request<Invoice[]>(`/invoices${customerId ? `?customerId=${customerId}` : ""}`),
  createInvoice: (input: { customerId: string; number: string; amount: number; dueDate: string }) =>
    request<Invoice>("/invoices", { method: "POST", body: JSON.stringify(input) }),
  addPayment: (invoiceId: string, amount: number) =>
    request<Invoice>(`/invoices/${invoiceId}/payments`, { method: "POST", body: JSON.stringify({ amount }) }),
  deleteInvoice: (id: string) => request<void>(`/invoices/${id}`, { method: "DELETE" }),

  listFollowups: (customerId: string) => request<Followup[]>(`/customers/${customerId}/followups`),
  createFollowup: (customerId: string, input: { note: string; promisedDate: string }) =>
    request<Followup>(`/customers/${customerId}/followups`, { method: "POST", body: JSON.stringify(input) }),

  getPriorities: () => request<PriorityEntry[]>("/priorities"),
};

export function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}
