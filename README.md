# CollectDesk

A small collections tracker for a distributor selling on credit. It answers one
question: **whom should I call today, and why?**

This is a fresh MERN build. The problem comes from my earlier product case
study, Udhaar Ledger, on collections for small distributors.

![Call today list](docs/call-today.png)

![Customer page with invoices and follow-ups](docs/customer.png)

## Features

- Add, edit and list customers, with search by name or phone.
- Create invoices with a due date; amounts are stored as integer paise.
- Record part or full payments; balance and status (open, partial, paid,
  overdue) update automatically, and overpayment is rejected even when two
  payments race each other.
- A ranked **Call today** list: every overdue customer, scored by overdue
  balance, how long it's been overdue, and whether they missed a promised
  payment, with the reason for each rank shown.
- Log a follow-up call with a promised payment date.
- CSV export of the customer list.

## Tech stack and architecture

- **Client:** TypeScript, Vite, React, React Router.
- **Server:** TypeScript, Express 5, Mongoose, Zod for request validation.
- One repo, `client/` and `server/` side by side. `server/src` is split into
  `models`, `routes`, `controllers`, `services`, `validators` and
  `middleware` — controllers only translate HTTP ↔ data; the rules that
  matter (overpayment, deletion guards, ranking) live in `services`, so they
  can be unit- and integration-tested without a controller in the way.

### Data model

| Collection | Main fields | Why this shape |
| --- | --- | --- |
| `customers` | name, phone, area, creditLimit | Referenced by the other two |
| `invoices` | customerId, number (unique), amount, balance, dueDate, payments[] | Embedded payments let one atomic update change balance and history together |
| `followups` | customerId, note, promisedDate, createdAt | Grows over time, so it stays separate |

### API

| Endpoint | Purpose |
| --- | --- |
| `GET, POST /api/customers` | List (optional `?search=`) and add |
| `GET, PATCH, DELETE /api/customers/:id` | View, edit, remove (blocked if money is still owed; also removes their settled invoices and follow-ups) |
| `GET, POST /api/invoices` | List (optional `?customerId=`) and create |
| `DELETE /api/invoices/:id` | Remove an invoice that has no payments yet |
| `POST /api/invoices/:id/payments` | Record a payment; rejects overpayment |
| `GET, POST /api/customers/:id/followups` | List and log a follow-up |
| `GET /api/priorities` | The ranked "Call today" list |

**Ranking rule:** overdue balance × age factor (1–30 days: 1; 31–60: 1.5; over
60: 2), × 1.25 after a missed promise. An invoice counts as overdue from the
day after its due date, and the promise checked is the most recently logged one.
This is a starting heuristic, not a validated model.

## Setup and run (fresh clone)

Prerequisites: Node 20+, a running MongoDB (local `mongod` or an Atlas URI).

```bash
# 1. Server
cd server
cp .env.example .env   # edit MONGODB_URI if not using the default local one
npm install
npm run seed             # optional sample data; WARNING: clears existing data first
npm run dev              # http://localhost:4000

# 2. Client (separate terminal)
cd client
npm install
npm run dev               # http://localhost:5173, proxies /api to :4000
```

Open `http://localhost:5173`. The client dev server proxies `/api/*` to the
Express server on port 4000.

### Production (one service)

With `NODE_ENV=production` the API also serves the built client, so a single
Node service hosts the whole app. From the repo root:

```bash
# build
npm --prefix client ci && npm --prefix client run build
npm --prefix server ci --include=dev && npm --prefix server run build
# run (set MONGODB_URI first)
NODE_ENV=production npm --prefix server start
```

## Testing

```bash
cd server
npm test
```

37 tests (Vitest + Supertest + an in-memory MongoDB) cover:

- Customer CRUD, search, and the block on deleting a customer who owes money.
- Invoice creation, duplicate invoice numbers (409), bad input (400).
- Part payment → full payment transitions and the resulting status.
- Overpayment rejection, including two payments sent concurrently.
- Invoice deletion, allowed with no payments and blocked once paid.
- The ranking heuristic's day-boundary cases (30/31/60/61 days) and the
  missed-promise multiplier.
- Follow-up logging, the priority list's reason text, the due-date boundary and
  which promise counts.
- Removal of related records when a customer is deleted, and malformed JSON.

## Known limitations

- No authentication — anyone with the URL can read and change the data.
- The ranking formula is a starting heuristic, not a validated model.
- A customer who paid part of a promised amount can still show a missed promise,
  because follow-ups record a date but no amount.
- Customers can be edited through the API but not yet from the screen.
- The client has no automated tests; its flows were checked in a browser.
- If deployed on a free-tier host, the first request after idling can be slow.

## Use of AI tools

AI coding assistants were used to write and review much of this code.

## Code0 activities

<!-- TODO before submitting: 3 to 5 activities you actually ran. For each:
what you asked, what Code0 found, what you checked or changed, one screenshot. -->
