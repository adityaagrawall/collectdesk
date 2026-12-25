# CollectDesk

Collections tracker for a distributor who sells on credit. It answers the
question asked every morning: **whom should I call today, and why?**

The problem comes from my earlier product case study, Udhaar Ledger, on
collections for small distributors.

![Overview](docs/overview.png)

## What it does

- **Overview:** outstanding and overdue money, ageing buckets, six months of
  collections, broken promises, recent payments.
- **Call today:** overdue customers ranked, each with the reason and the maths
  behind the rank. Filter by area to plan a route. Call, open a ready-written
  WhatsApp reminder, or log the call from the card.
- **Promise tracking:** a logged call records the promised date and, optionally,
  the amount. Payments then mark it kept, broken or pending. Customers with a
  live promise drop below those who need a call now.
- **Credit control:** an invoice that would exceed a credit limit is blocked
  unless you explicitly allow it.
- Customers, invoices and part payments (UPI, cash, bank, cheque), search, CSV
  export, phone-friendly layout, optional passcode.

| Call today | Customer page |
| --- | --- |
| ![Call today](docs/call-today.png) | ![Customer](docs/customer.png) |

## Stack and architecture

MERN with TypeScript: React 18 + Vite + React Router on the client; Express 5,
Mongoose and Zod on the server. No UI or chart libraries.

`routes → controllers → services → models`. Business rules live in `services`:
`ranking.ts`, `promise.ts`, `priorityService.ts`, `dashboardService.ts`.

| Collection | Main fields | Why this shape |
| --- | --- | --- |
| `customers` | name, phone, area, creditLimit | Referenced by the other two |
| `invoices` | customerId, number (unique), amount, balance, dueDate, payments[] | Embedded payments let one atomic update change balance and history together |
| `followups` | customerId, note, promisedDate, promisedAmount | Grows over time, so it stays separate |

Money is stored as integer paise. Overdue status and promise outcomes are
computed when read, so they never go stale.

### API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/dashboard` | Totals, ageing, monthly collections |
| `GET /api/priorities` | Ranked call list |
| `GET, POST /api/customers`, `GET, PATCH, DELETE /api/customers/:id` | Customers (delete is blocked while money is owed) |
| `GET, POST /api/customers/:id/followups` | Calls and promises |
| `GET, POST /api/invoices`, `DELETE /api/invoices/:id` | Invoices (deletable only before any payment) |
| `POST /api/invoices/:id/payments` | Record a payment; overpayment is rejected atomically |
| `GET /api/auth/status`, `POST /api/auth/login` | Optional passcode |

**Ranking:** overdue balance × age factor (1–30 days: 1; 31–60: 1.5; over 60:
2), × 1.25 if the latest promise was broken. This is a starting heuristic, not a
validated model.

## Run it

Needs Node 20+ and MongoDB (local or an Atlas URI).

```bash
# terminal 1
cd server
cp .env.example .env
npm install
npm run seed   # demo data. WARNING: clears the database first
npm run dev    # API on :4000

# terminal 2
cd client
npm install
npm run dev    # open http://localhost:5173
```

## Deploy

`render.yaml` deploys the app as one service: the API also serves the built
client. Create a MongoDB Atlas database, then set `MONGODB_URI` and
`APP_PASSWORD` when Render asks.

## Testing

```bash
cd server && npm test
```

46 tests (Vitest, Supertest, in-memory MongoDB): overpayment including
concurrent requests, deletion guards, credit limit, ranking boundaries, promise
outcomes, call-list order, dashboard totals, passcode, and input validation. The
client has no automated tests; its main flows were checked in a browser.

## Known limitations

- One shared passcode, not user accounts or roles.
- The ranking formula is not validated against real collection outcomes.
- The credit limit check can be passed by two invoices created at the same instant.
- The dashboard totals are computed in memory; a large ledger would need
  database aggregation.
- Payments cannot yet be edited or reversed.

## Use of AI tools

AI coding assistants were used to write and review much of this code.

## Code0 activities

<!-- TODO before submitting: 3 to 5 activities you actually ran. For each:
what you asked, what Code0 found, what you checked or changed, one screenshot. -->
