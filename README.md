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

74 tests (Vitest, Supertest, in-memory MongoDB): overpayment including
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
- No idempotency key on recording a payment: a lost response followed by a
  client retry can record the same payment twice if the balance still covers
  it (found via Code0, see below).
- The ranking formula is implemented twice: once in `services/ranking.ts`
  (what the unit tests exercise) and again, inline, in the live call-list
  query in `services/priorityService.ts`. The two can drift apart silently
  (found via Code0, see below); should be unified to one shared calculation.

## Use of AI tools

AI coding assistants were used to write and review much of this code.

## Code0 activities

### 1. Trace "record payment" from the form to the database

**Asked:** "Trace what happens when a payment is recorded, from the button in
the UI to the database write. Walk through every file and function in the
path."

**What it found:** the full chain — `CustomerDetailPage.tsx` button →
`PaymentDialog` → `FormDialog.submit()` → `api.addPayment()` → Express
middleware (`cors`, `requireAuth`, `validateBody(createPaymentSchema)`,
`asyncHandler`) → `invoiceController.addPayment` →
`invoiceService.addPayment`'s single atomic
`Invoice.findOneAndUpdate({ _id, balance: { $gte: amount } }, { $inc, $push })`
→ `deriveStatus()` recomputes `paid`/`overdue`/`partial`/`open` on read → the
UI calls `reload()` to refresh customer, invoices and promises.

**What I checked:** opened `invoiceService.ts` and confirmed the
`findOneAndUpdate` filter really does gate the balance check and the
decrement in one atomic write (so two concurrent payments can't both
overpay), and reran `cd server && npm test` to confirm the existing
concurrent-payment case in `invoices.test.ts` still passes.

**Outcome:** correct and useful — it also surfaced something real I hadn't
noticed: there's no idempotency key on `addPayment`, so a lost response
followed by a client retry can record the same payment twice as long as the
balance still covers it. Noted as a known limitation above; not fixed before
submission.

![Code0 tracing the payment-recording path](docs/code0-activity-1-payment-trace.webp)

### 2. Add delete for an invoice with no payments

**Asked:** "Add a DELETE endpoint for an invoice that has no payments yet:
route, controller, service guard, and a test for it."

**What it found:** the feature already existed — `DELETE /api/invoices/:id`
(`routes/invoices.ts:12`) → `invoiceController.remove` → `invoiceService.
deleteInvoice`'s guard (`payments: { $size: 0 }`), with tests covering
deleting an unpaid invoice and a 409 on a paid one. It read the test file,
ran the suite itself (11/11 passing) before claiming anything, and correctly
flagged a real gap: deleting a non-existent invoice id wasn't tested for the
404 case.

**What I checked:** confirmed the guard really is in `invoiceService.ts` and
that the delete button in `CustomerDetailPage.tsx` only renders when an
invoice has zero payments — so the UI can't even offer to delete one that
has them.

**Outcome:** correct — asked it to add the missing 404 test case, which it
did; the suite still passes in full afterward.

![Code0 verifying the delete-invoice guard and tests](docs/code0-activity-2-delete-invoice.webp)

### 3. Add a search box on Customers

**Asked:** "Add a search box on the Customers page that filters by name or
phone number."

**What it found:** the feature already existed — search box in
`CustomersPage.tsx` (250ms debounce), filtering via `listCustomers()` in
`customerService.ts` (case-insensitive regex on name and phone). All 9
customer tests passed before it changed anything. It then flagged a real
gap: phone search matched the saved digits literally, so searching
`9876543210` wouldn't find a number saved as `98765 43210`.

**What I checked:** asked it to fix that; it added `phonePattern()` to strip
spaces/dashes from both the stored number and the query before matching, and
a new test with a spaced and a dashed number. Reran `cd server && npm test`
myself — 48/48 pass, including the empty-result, partial-name and both
phone-format cases.

**Outcome:** correct, and it was honest about the edge it didn't cover:
a number saved without its country code (`+91`) still won't match a search
that includes one.

![Code0 adding punctuation-insensitive phone search](docs/code0-activity-3-search-phone-fix.webp)

### 4. Write ranking/promise tests and prove they catch a broken formula

**Asked:** "Write a test for the ranking/promise rules using Test Writer,
then help me confirm it actually catches a broken ranking formula."

**What it did:** called out to its Test Writer sub-agent for a first draft,
checked the draft's expected values against the real code and README before
adding anything, then added 26 cases to a new `server/tests/rules.test.ts`.
To actually prove the tests mean something, it broke `rankingScore()` in
`ranking.ts` five separate ways (age cut-off, age factor, missed-promise
penalty) and separately broke the penalty in the live call list in
`priorityService.ts`, reran the suite after each break, confirmed specific
tests failed, then restored the original code.

**What it found:** a real structural problem, not just a passing test — the
ranking formula is implemented twice. `rankingScore()` in `ranking.ts` is
what `ranking.test.ts` exercises, but the live call list in
`priorityService.ts` (lines 52 and 68) computes its own score inline and
never calls `rankingScore()`. When it broke only the call list's penalty,
the old 26 tests stayed green — they only cover `ranking.ts` — while the two
formulas were already allowed to drift apart. The new tests in
`rules.test.ts` cover both paths, so they catch it.

**What I checked:** ran `cd server && npm test` myself — 74/74 pass. Then,
per its own "try it yourself" suggestion, changed the `1.25` promise penalty
in `priorityService.ts:68` to `1`, reran only
`npx vitest run tests/rules.test.ts`, confirmed 2 tests failed, and changed
it back.

**Outcome:** correct, and the most useful finding of the five activities —
it didn't just add tests, it showed the existing tests had a real blind
spot. Not fixed before submission (unifying the two implementations is real
refactor work); left as a known limitation.

![Code0 breaking the ranking formula five ways to prove its new tests catch it](docs/code0-activity-4-ranking-tests.webp)

<!-- TODO: activity 5, same format -->
