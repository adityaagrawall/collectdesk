export interface Customer {
  _id: string;
  name: string;
  phone: string;
  area: string;
  creditLimit: number;
  outstanding?: number;
  overdue?: number;
}

export type InvoiceStatus = "open" | "partial" | "paid" | "overdue";

export type PaymentMode = "cash" | "upi" | "bank" | "cheque";

export interface Payment {
  _id: string;
  amount: number;
  paidAt: string;
  mode?: PaymentMode;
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
  promisedAmount?: number;
  createdAt: string;
  status: PromiseStatus;
}

export type PromiseStatus = "kept" | "broken" | "pending";

export interface PriorityEntry {
  customerId: string;
  customerName: string;
  phone: string;
  area: string;
  score: number;
  level: "high" | "medium" | "low";
  waiting: boolean;
  overdueBalance: number;
  ageWeighted: number;
  maxDaysOverdue: number;
  invoiceCount: number;
  missedPromise: boolean;
  promiseStatus: PromiseStatus | null;
  promisedDate: string | null;
  lastContact: string | null;
  reason: string;
}

export interface Dashboard {
  outstanding: number;
  overdue: number;
  dueNext7Days: number;
  collectedLast30Days: number;
  customersOverdue: number;
  brokenPromises: number;
  ageing: { notDue: number; days1to30: number; days31to60: number; over60: number };
  monthly: { month: string; amount: number }[];
  recentPayments: {
    id: string;
    amount: number;
    paidAt: string;
    mode: PaymentMode;
    invoiceNumber: string;
    customerId: string;
    customerName: string;
  }[];
  callFirst: PriorityEntry[];
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...options,
  });
  if (res.status === 401 && !path.startsWith("/auth/")) {
    sessionStorage.removeItem(TOKEN_KEY);
    window.location.reload();
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, body.message ?? `Request failed with status ${res.status}`);
  }
  return body as T;
}

export const TOKEN_KEY = "collectdesk-token";

export const api = {
  authStatus: () => request<{ required: boolean; signedIn: boolean }>("/auth/status"),
  login: (password: string) =>
    request<{ token: string }>("/auth/login", { method: "POST", body: JSON.stringify({ password }) }),
  getDashboard: () => request<Dashboard>("/dashboard"),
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
  createInvoice: (input: { customerId: string; number: string; amount: number; dueDate: string; allowOverLimit?: boolean }) =>
    request<Invoice>("/invoices", { method: "POST", body: JSON.stringify(input) }),
  addPayment: (invoiceId: string, amount: number, mode: PaymentMode) =>
    request<Invoice>(`/invoices/${invoiceId}/payments`, { method: "POST", body: JSON.stringify({ amount, mode }) }),
  deleteInvoice: (id: string) => request<void>(`/invoices/${id}`, { method: "DELETE" }),

  listFollowups: (customerId: string) => request<Followup[]>(`/customers/${customerId}/followups`),
  createFollowup: (customerId: string, input: { note: string; promisedDate: string; promisedAmount?: number }) =>
    request<Followup>(`/customers/${customerId}/followups`, { method: "POST", body: JSON.stringify(input) }),

  getPriorities: () => request<PriorityEntry[]>("/priorities"),
};

export function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function toPaise(value: number): number {
  return Math.round(value * 100);
}
