# Eventide — Event Ticket Booking System

A production-minded ticket booking platform built for the **Incubyte TDD kata**. Eventide pairs a
rigorous, transaction-safe inventory engine with a polished React front end: discover events, book
seats atomically, cancel with automatic seat restoration, and manage the catalogue from an admin
studio.

- **Backend:** Node.js + TypeScript + Express + MongoDB (Mongoose)
- **Frontend:** React 18 + React Router + Tailwind CSS (plain JSX, as requested)
- **Tests:** 114 passing backend tests against a real ephemeral MongoDB replica set
- **Coverage:** 92.64% statements / 71.18% branches / 95.73% functions / 92.92% lines

> The system deliberately uses real MongoDB transactions. A standalone `mongod` will **not** work;
> use MongoDB Atlas or a local replica set.

---

## Table of contents

1. [Feature tour](#feature-tour)
2. [Screenshots](#screenshots)
3. [Architecture](#architecture)
4. [Project layout](#project-layout)
5. [Getting started](#getting-started)
6. [Demo in 5 minutes (no Atlas needed)](#demo-in-5-minutes-no-atlas-needed)
7. [Environment variables](#environment-variables)
8. [API reference](#api-reference)
9. [Business rules and invariants](#business-rules-and-invariants)
10. [Design decisions](#design-decisions)
11. [Testing](#testing)
12. [Security](#security)
13. [My AI Usage](#my-ai-usage)
14. [Known limitations and next steps](#known-limitations-and-next-steps)

---

## Feature tour

### Members

- Sign up and sign in with JWT sessions; the account survives refreshes.
- Browse upcoming events as a responsive ticket-style grid.
- Search and filter by free text, venue, category, date range, and price range — debounced and
  cancel-safe.
- Book a number of seats in a modal with live seat availability and total price.
- Idempotent booking requests (`Idempotency-Key`) prevent accidental double reservations.
- View upcoming, past, and cancelled bookings with event details and cancellation dates; search
  history locally.
- Cancel a confirmed booking before the event starts; seats return to inventory exactly once.

### Administrators

- Everything a member can do, plus an **Admin studio**.
- Create events, including past events (kept for audit; they cannot be booked).
- Edit any field with partial updates; capacity is safely re-derived when available seats change.
- Add inventory in bulk while keeping total capacity consistent.
- Delete events, blocked automatically while confirmed bookings exist.
- Include past events in the catalogue search.
- See live catalogue and booking metrics: total and cancelled bookings, available seats, and
  event-level booking counts.

### Experience

- Dark, high-contrast visual system with Space Grotesk / Inter, responsive layouts, keyboard-friendly
  dialogs, focus trapping, skip link, reduced-motion-safe transitions, and accessible live toasts.
- Every loading state has a skeleton; every failure has a clear message and retry action.
- Route guards redirect guests to sign-in and non-admins away from the studio.

---

## Screenshots

Captured from the running application (headless Chrome, 1440×950) against the demo replica set.

### Sign in

![Eventide sign-in page](screenshots/01-login.png)

### Register

![Eventide registration page](screenshots/02-register.png)

### Upcoming events catalogue with search and filters

![Eventide events catalogue](screenshots/03-events-catalogue.png)

### Booking modal — choose seats, total updates live

![Eventide booking modal](screenshots/04-booking-modal.png)

### My bookings with cancellation

![Eventide My Bookings page](screenshots/05-my-bookings.png)

### Admin studio — catalogue metrics and event controls

![Eventide admin studio](screenshots/06-admin-studio.png)

---

## Architecture

```
┌──────────────────────────────┐        HTTPS / JSON        ┌──────────────────────────────┐
│  React SPA (Vite, :5173)     │  ───────────────────────▶  │  Express API (TS, :4000)     │
│                              │                            │                              │
│  AuthContext   ToastContext  │                            │  request context + security  │
│  useEventSearch              │                            │  auth / role / validation    │
│  pages + modals              │                            │  controllers → services      │
└──────────────────────────────┘                            │  repositories (Mongoose)     │
                                                            └──────────────┬───────────────┘
                                                                           │
                                                       ┌───────────────────▼───────────────────┐
                                                       │ MongoDB replica set                   │
                                                       │ users · events · bookings             │
                                                       │ multi-document transactions           │
                                                       └───────────────────────────────────────┘
```

Layering, from the outside in:

- **Routes** wire HTTP verbs, auth, role and schema middleware.
- **Controllers** only translate request/response and status codes.
- **Services** own business rules and open transaction boundaries.
- **Repositories** own Mongo queries, including the atomic seat predicates.
- **Domain modules** own pure rules: money in integer cents, time boundaries, normalization, search
  filter construction.

The composition root is `backend/src/app.ts`, which accepts injectable repositories, clock,
transaction runner and crypto options. This is what lets tests use fakes for edge cases without
weakening production paths.

---

## Project layout

```
.
├── backend/
│   ├── scripts/
│   │   ├── demo-mongo.ts          # disposable one-node replica set
│   │   └── seed-demo.ts           # rich, additive demo catalogue
│   ├── src/
│   │   ├── app.ts                 # composition root
│   │   ├── server.ts              # connect, seed admin, listen, graceful shutdown
│   │   ├── config/env.ts          # strict Zod environment validation
│   │   ├── db/                    # connection, transaction runner, duplicate-key helper
│   │   ├── domain/                # money, time, normalization, search, types, clock
│   │   ├── errors/AppError.ts
│   │   ├── middleware/            # auth, roles, validation, rate limit, security, errors
│   │   ├── models/                # User, Event, Booking schemas + indexes
│   │   ├── modules/
│   │   │   ├── auth/              # register, login, me, JWT, bootstrap admin
│   │   │   ├── events/            # CRUD, search, add seats
│   │   │   └── bookings/          # book, my bookings, cancel, idempotency
│   │   ├── routes/
│   │   └── utils/                 # DTO mapping, structured logger
│   └── tests/
│       ├── helpers/               # real replica set + factories
│       ├── integration/           # auth, events, bookings, security, concurrency
│       └── unit/                  # domain math, time, search, tokens, limiter
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── components/            # design system, cards, modals, filters, guards
│   │   ├── context/               # AuthContext, ToastContext
│   │   ├── hooks/                 # debounce, event search
│   │   ├── pages/                 # login, register, events, bookings, admin, 404
│   │   ├── utils/format.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── tailwind.config.js
│   └── vite.config.js
├── screenshots/                   # final application screenshots (embedded above)
├── docs/                          # curated design-debate and verification notes
├── prompts/                       # raw OpenCode session exports (opencode session export --sanitize)
├── README.md
└── TEST_REPORT.md
```

---

## Getting started

### Prerequisites

| Requirement | Version |
| --- | --- |
| Node.js | 20 or newer (developed on 22.19.0) |
| npm | 10 or newer |
| MongoDB | Atlas cluster or local replica set (transactions required) |

### 1. Install

From the repository root:

```bash
npm install
```

This installs both workspaces (`backend`, `frontend`) with one lockfile.

### 2. Configure the backend

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

- `MONGODB_URI` — your Atlas URI (include the database name) or a local replica-set URI.
- `JWT_SECRET` — at least 32 characters. Generate one:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — optional bootstrap admin; both are blank in the example. Set
  both to unique values if you need an admin account. On first boot Eventide creates the admin only
  if the email is unused. If the email already belongs to a non-admin account, startup aborts rather
  than silently elevating it.

The front end defaults to `http://localhost:4000/api`. To point elsewhere, copy
`frontend/.env.example` to `frontend/.env` and set `VITE_API_URL`.

### 3. Run

Two terminals from the repository root:

```bash
npm run dev:backend     # http://localhost:4000
npm run dev:frontend    # http://localhost:5173
```

Open <http://localhost:5173>. If bootstrap admin credentials are configured in `.env`, use them;
otherwise register a normal member account.

### 4. Production build

```bash
npm run build           # compiles backend to dist/ and builds the frontend to dist/
```

---

## Demo in 5 minutes (no Atlas needed)

The repository includes a disposable **real** MongoDB replica set and a demo catalogue. Nothing is
mocked; the server runs the same transactions as production.

**Terminal 1 — start the replica set** (writes `backend/.demo-mongo-uri`):

```bash
npm run demo:mongo
```

**Terminal 2 — seed the catalogue**, once the URI is printed:

```bash
npm run seed:demo
```

**Terminal 3 — start the API against that replica set** (PowerShell):

```powershell
$env:MONGODB_URI = (Get-Content backend/.demo-mongo-uri -Raw).Trim()
$env:JWT_SECRET = 'eventide-demo-secret-please-replace-in-production-0123456789'
$env:ADMIN_EMAIL = 'admin@eventide.dev'
$env:ADMIN_PASSWORD = 'AdminPass123!'
npm run dev:backend
```

**Terminal 4 — start the UI:**

```bash
npm run dev:frontend
```

These demo credentials are for the disposable local database only: `admin@eventide.dev` /
`AdminPass123!`. Never reuse them outside the local demo.

The seed creates ten events relative to the moment it runs, including one sold-out event and one past
event (visible in the admin studio when "Include past events" is on). Bookings you create are real and
will change inventory.

> `demo-mongo` keeps a temporary marker file in `backend/.demo-mongo-uri` (git-ignored) so the seed
> script can find the random port. Stop it with `Ctrl+C`.

---

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | no | `development` | `development`, `test`, `production` |
| `PORT` | no | `4000` | API port |
| `MONGODB_URI` | yes | `mongodb://127.0.0.1:27017/eventide` | Must point at a replica set for transactions |
| `JWT_SECRET` | yes | — | At least 32 characters |
| `JWT_EXPIRES_IN` | no | `1d` | Access-token lifetime (jsonwebtoken format) |
| `CORS_ORIGIN` | no | `http://localhost:5173` | Comma-separated exact origin allow-list |
| `ADMIN_EMAIL` | no | — | Bootstrap admin email |
| `ADMIN_PASSWORD` | no | — | Bootstrap admin password (8–72 chars) |
| `BCRYPT_ROUNDS` | no | `12` | bcrypt cost; tests use 4 |
| `AUTH_RATE_LIMIT_MAX` | no | `20` | Auth attempts per window per key |
| `AUTH_RATE_LIMIT_WINDOW_MS` | no | `900000` | Rate-limit window (15 minutes) |

`backend/src/config/env.ts` validates all of this at import time and refuses to start with a partial
admin configuration or a weak JWT secret.

---

## API reference

Base URL: `http://localhost:4000/api`

All errors use one envelope:

```json
{
  "message": "Human-readable explanation.",
  "code": "MACHINE_READABLE_CODE",
  "details": [{ "field": "email", "message": "A valid email address is required." }],
  "requestId": "…"
}
```

`details` is present for validation failures; `requestId` is always returned.

### Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | none | `200` when the DB is connected, `503` otherwise |

### Authentication

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| `POST` | `/auth/register` | none, rate limited | `{ email, password, name? }` | `201 { token, user }` |
| `POST` | `/auth/login` | none, rate limited | `{ email, password }` | `200 { token, user }` |
| `GET` | `/auth/me` | Bearer | — | `200 { user }` |

Registration always creates a `user` role; a supplied role is ignored. Reserved emails and passwords
are normalized per `normalize.ts` (email lowercased, codes uppercased, categories lowercased).

### Events

Every `/events*` route requires a Bearer token. Mutating routes additionally require the `admin`
role, which is read from the database on every request (never trusted from the token).

| Method | Path | Role | Description |
| --- | --- | --- | --- |
| `GET` | `/events` | member | Bare array of upcoming events, soonest first |
| `GET` | `/events/search` | member | Bare array with filters; strict query schema |
| `GET` | `/events/admin/stats` | admin | Dashboard totals and per-event booking/inventory statistics |
| `POST` | `/events` | admin | Create an event |
| `PUT` | `/events/:id` | admin | Partial update |
| `DELETE` | `/events/:id` | admin | Delete an event (`204`) |
| `POST` | `/events/:id/add-seats` | admin | Add inventory |
| `POST` | `/events/:id/book` | member | Reserve seats |

#### Search query parameters

| Parameter | Format | Notes |
| --- | --- | --- |
| `q` | string ≤ 64 | Matches name **or** venue, case-insensitive, regex-escaped |
| `name` | string ≤ 64 | Name substring |
| `venue` | string ≤ 80 | Venue substring |
| `category` | string ≤ 40 | Exact, lowercased |
| `from` / `to` | `YYYY-MM-DD` or ISO-8601 with timezone | Inclusive; `from` expands to start of day, `to` to end of day |
| `minPrice` / `maxPrice` | non-negative decimal, ≤ 2 places | Interpreted as USD and compared in cents |
| `includePast` | `true` / `false` | Default `false`; **admins only** when `true` |

Unknown parameters are rejected (`400 VALIDATION_ERROR`) because the schema is strict.

#### Event DTO

```json
{
  "id": "…",
  "eventCode": "MIDNIGHT-JAZZ",
  "name": "Midnight Jazz on the Rooftop",
  "venue": "The Skyline Terrace, New York",
  "category": "concert",
  "dateTime": "2026-12-23T15:30:00.000Z",
  "ticketPrice": 49,
  "seatsAvailable": 12,
  "capacity": 120,
  "createdAt": "…",
  "updatedAt": "…"
}
```

`ticketPrice` is a decimal number in the API even though it is stored as integer cents.

### Bookings

| Method | Path | Auth | Body | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/bookings/me` | member | — | `200` bare array, newest first |
| `POST` | `/bookings/:id/cancel` | owner | — | `200` cancelled booking |

Booking request:

```http
POST /api/events/:id/book
Authorization: Bearer <token>
Idempotency-Key: 7f24c2d0-…
Content-Type: application/json

{ "tickets": 2 }
```

`Idempotency-Key` is optional, 8–128 characters of `A-Z a-z 0-9 . _ : -`. Replaying the same key and
payload returns the original booking with `200` and `Idempotency-Replayed: true`; reusing a key for a
different payload returns `409 IDEMPOTENCY_CONFLICT`.

#### Booking DTO

```json
{
  "id": "…",
  "userId": "…",
  "eventId": "…",
  "event": {
    "eventCode": "AURORA-26",
    "name": "Neon Skyline — Aurora Live",
    "venue": "Bluebird Rooftop, Chicago",
    "category": "concert",
    "dateTime": "2026-12-15T14:30:00.000Z"
  },
  "tickets": 2,
  "unitPrice": 72,
  "totalPrice": 144,
  "status": "confirmed",
  "bookedAt": "…",
  "cancelledAt": "…"
}
```

The event snapshot is frozen at booking time. Later price, name or venue changes do not rewrite
history.

The admin dashboard endpoint returns a `summary` with total events, bookings, confirmed and
cancelled bookings, confirmed tickets, available seats, and capacity. Its `eventStats` array includes
booking and cancellation counts, confirmed tickets, capacity, and current seats available for each
event.

### Status codes and error codes

| Status | When |
| --- | --- |
| `400` | Schema validation, malformed id, invalid range, invalid JSON, bad idempotency key |
| `401` | Missing/invalid/expired token, bad credentials |
| `403` | Authenticated non-admin on a mutating route, or non-admin `includePast=true` |
| `404` | Missing event/booking **or** a booking owned by someone else |
| `409` | Duplicate event code/email, not enough seats, event started, already cancelled, event has bookings, idempotency conflict |
| `413` | Request body > 16 KB |
| `429` | Auth rate limit exceeded |

---

## Business rules and invariants

These are enforced in services, repositories and database constraints — not only in the UI.

1. **Money is exact.** Prices are converted to integer cents at the boundary; totals are computed in
   integer space. No floating-point arithmetic touches the ledger.
2. **No overselling.** Booking reserves seats with one conditional `findOneAndUpdate`:
   `{ _id, dateTime: { $gt: now }, seatsAvailable: { $gte: tickets } }`. The decrement happens only if
   every condition still holds.
3. **Bookings are transactional.** Reserving seats and inserting the booking happen in one
   multi-document transaction with snapshot read concern and majority write concern.
4. **Cancellation is exactly-once.** The booking flips to `cancelled` and seats are released in the
   same transaction. A capacity guard prevents a double refund even if a bug slips through.
5. **History is immutable.** Bookings store a snapshot of event code, name, venue, category, date and
   unit/total price.
6. **Start time is a hard boundary.** Booking and cancellation both require `dateTime > now`.
7. **Capacity can never be exceeded.** Releasing seats is bounded by `capacity`; adding seats
   increases both `capacity` and `seatsAvailable`; correcting `seatsAvailable` re-derives `capacity`
   as `available + confirmedTickets`.
8. **Deletion respects commitments.** An event with confirmed bookings cannot be deleted (`409`);
   cancelled-only events can be removed.
9. **Past events exist but are hidden.** Admins may create them (useful for testing and audit), the
   default catalogue excludes them, and only admins may request `includePast=true`.
10. **Codes are unique.** The unique index is the source of truth; duplicate-key errors become `409`
    even under a race. Codes are stored uppercase, categories lowercase, emails lowercase.
11. **Roles are never inferred from input.** Public registration always creates `user`; the bootstrap
    admin refuses to elevate an existing account; authorization re-reads the role from the database.
12. **Ownership is private.** Asking to cancel someone else's booking returns `404`, identical to a
    missing booking, so ids cannot be enumerated.

---

## Design decisions

| Decision | Rationale |
| --- | --- |
| **Express + TypeScript** | Explicit layering, small surface area, easy to test. Types guard the service/repository contracts. |
| **Mongoose + real transactions** | Booking spans two collections. Compensating writes would be fragile; transactions are the correct tool. Atlas and test replica sets both support them. |
| **Integer cents** | Eliminates floating-point drift and makes snapshots auditable. Decimal conversion happens only at the DTO/schema boundary. |
| **Conditional updates + transactions** | Belt and braces. The transaction makes booking atomic; the predicate makes the seat decrement safe even under high contention. |
| **Optional idempotency key** | Protects against double-taps and retries without forcing clients to implement it. A hashed payload + unique partial index makes replay detection race-safe. |
| **404 for non-owner cancellation** | Avoids leaking booking existence. |
| **Bare arrays for list/search** | The brief describes list-style responses; adding pagination now would be speculative. Matching is documented so it can evolve. |
| **Past events can be created** | The assessment expects booking a past event to fail; keeping them out of default lists preserves a clean member experience. |
| **Partial PUT with `seatsAvailable`** | Admins need corrections, but refunds must remain bounded. Capacity is re-derived from confirmed tickets. |
| **Plain JSX front end** | Keeps the implementation strictly within the requested React/HTML/CSS/Tailwind stack; no extra type layer. |
| **Client-side sorting for admin** | The API already sorts by date; the studio groups upcoming before past for operational clarity without adding API surface. |

### Transaction boundaries

| Operation | Transaction | Notes |
| --- | --- | --- |
| Book | yes | reserve seats + insert booking |
| Cancel | yes | mark cancelled + release seats + capacity guard |
| Update event | yes | conflict checks + capacity re-derivation + update |
| Delete event | yes | confirmed-ticket check + delete |
| Add seats | no | one atomic conditional `$inc` is sufficient |
| Create event | no | single insert with a unique index |

---

## Testing

### Commands

```bash
npm test                 # 114 tests, all integration + unit
npm run test:coverage    # same, with coverage report in backend/coverage/
```

The suite starts a **real one-node MongoDB replica set** with `mongodb-memory-server` for each run,
connects Mongoose to a random database name, and drops it afterwards. No in-memory stubs, no mocked
database. Tests run with `--runInBand` because the replica set is shared within the suite.

### What is covered

| Suite | Focus |
| --- | --- |
| `tests/integration/auth.test.ts` | Registration, role stripping, duplicate emails, validation, login enumeration resistance, tokens, admin bootstrap |
| `tests/integration/admin-stats.test.ts` | Admin-only dashboard access, aggregate totals, cancellations, per-event booking and inventory statistics |
| `tests/integration/events.test.ts` | Create/list/search/update/delete/add-seats, normalization, date and price bounds, strict queries, regex escaping, capacity invariants |
| `tests/integration/bookings.test.ts` | Booking, price snapshots, past events, last seat, ownership, cancellation, refunds, idempotency |
| `tests/integration/concurrency.test.ts` | 20 parallel bookings, parallel cancellations, 10 parallel replays, conflicting idempotency payloads, booking vs cancellation, add-seats vs booking, delete vs book, seat correction vs booking |
| `tests/integration/security.test.ts` | Security headers, CORS, malformed JSON, body limits, prototype pollution, NoSQL operators, alg:none tokens, rate limiting, password-hash leakage, XSS-shaped data |
| `tests/unit/domain.test.ts` | Money conversion, precision, time boundaries, normalization, search filter composition, limiter, JWT/idempotency hashing |

See [`TEST_REPORT.md`](./TEST_REPORT.md) for the full matrix, coverage table, and the live browser
end-to-end checklist.

---

## Security

- **Passwords:** bcrypt (cost 12 by default). Login compares against a fixed dummy hash for unknown
  emails so timing does not reveal account existence.
- **Tokens:** short-lived JWT access tokens; role is re-read from the database. `alg:none` and forged
  role claims are rejected.
- **Transport posture:** request ids, defensive headers (nosniff, DENY framing, no referrer,
  permissions policy, restrictive CSP for the API), exact-origin CORS allow-list.
- **Input handling:** strict Zod schemas, `query parser: simple`, JSON body limit 16 KB, regex input
  escaped, mass-assignment stripped.
- **Abuse protection:** fixed-window rate limiting per IP + email on register/login. (In-memory
  limiter; see limitations.)
- **Errors:** no stack traces, storage internals, or password hashes in responses. Server errors log
  with a request id.
- **Privacy:** non-owner booking access is indistinguishable from a missing booking.

---

## My AI Usage

### Which AI tools I used

- **OpenCode** (desktop app, CLI 2.2.7) with the **Muse Ember 1.1 Free** model (Meta MSL) as the
  primary coding agent for this assessment.
- **OpenCode subagents** (the same tool, spawned as independent reviewer sessions) for the design
  debate and the later compliance audits described below.

No other AI tools were used on this assessment.

### How I used them

- **Requirements analysis and design debate.** I had three subagents independently read the
  assessment PDF as (1) API/domain reviewer, (2) security reviewer, and (3) concurrency/TDD
  reviewer. They were instructed to contradict each other on the decisions that matter: ownership
  responses (403 vs an existence-hiding 404 on cancellation), whether event reads are protected,
  pagination, capacity semantics, deleting an event that has bookings, past-event handling, and
  retry/idempotency behaviour. The synthesis — endpoint table, error envelope, status-code map,
  inventory invariant (`seatsAvailable + confirmedTickets == capacity`), and transaction boundaries —
  was written down as a contract **before** production code was written. My curated notes of that
  debate live in [`docs/`](./docs/); they are my own synthesis, not a substitute for the raw history.
- **Implementation.** The main agent built the backend (Express/TypeScript modules: domain,
  repositories, services, middleware), the MongoDB data model and transactions, the React SPA, the
  demo replica-set/seed scripts, the test suite, and this documentation, following the agreed
  contract. I directed scope, stack constraints (only the approved stack plus the minimal libraries
  listed in the project layout), and business-rule interpretations where the PDF is ambiguous.
- **Testing and debugging.** AI drafted and then executed the backend tests (114 tests against a
  real ephemeral MongoDB replica set, including a concurrency suite), production builds, and live
  end-to-end API/browser checks. Failures found this way — transaction requirements, idempotency
  races, seat-correction capacity drift, a frontend sold-out label bug — were fixed and re-verified.
- **Independent audits.** Two further subagents (one extracting requirements from the PDF alone, one
  auditing this repository against them) and my own re-runs of tests/builds/live flows were used to
  check every aspect. That audit found the submission gaps fixed in the final pass: Git history and
  bundle, raw `prompts/` exports, README screenshots (captured with headless Chrome after the
  in-app browser screenshot feature reported `Screenshot needs a visible tab`), and this section.
- **Transparency artefacts.** [`prompts/`](./prompts/) contains the raw session exports produced by
  `opencode session export --sanitize` — the main assessment session and the subagent review
  sessions — saved exactly as exported, with only the tool's own sanitisation of sensitive data.
  Every AI-assisted commit in the Git history carries an
  `OpenCode <AI@users.noreply.github.com>` co-author trailer.

### My reflection on how AI impacted my workflow

AI changed the shape of this project less by writing code faster than by forcing explicit decisions
earlier. Making three reviewers argue produced a sharper contract than a single pass would have:
the traps that matter here (double refunds, lost-update races on the last seat, duplicate bookings
on retry, a login endpoint acting as an account oracle, registration as a privilege-escalation
path) surfaced in debate, before they could become bugs. It also made boilerplate, test matrices,
and documentation drafting much faster, which left more time for verification.

The same process taught me where **not** to trust it. AI-generated prose drifted from reality in
small ways (for example a wrong health-endpoint path in an earlier README draft, and an initially
curated — effectively edited — prompt transcript, which the assessment explicitly forbids). Two of
the four submission issues the audit found were documentation/process artefacts that code tests
cannot catch. The workflow that worked was therefore: constrain the model with a written contract,
make independent agents contradict each other, and then demand executable proof — tests on a real
database, clean production builds, and live flows — for every claim. AI impacted my workflow most
as a fast, fallible collaborator whose output only counted once it was verified; the judgement
calls (ambiguous spec points, product trade-offs, submission compliance) stayed mine, and being
able to discuss them is exactly where the human part of this kata sits.

---

## Known limitations and next steps

- **No payment provider.** The kata models reservations, not settlement.
- **Access tokens only.** Refresh tokens, revocation lists, and device sessions are out of scope.
- **Rate limiting is in-process.** A multi-instance deployment should move it to Redis or a gateway.
- **No pagination.** Lists are documented as bare arrays; this is a deliberate scope decision.
- **Admin bootstrap only.** There is no invitation or role-management UI yet.
- **No email notifications.** Booking confirmation is in-app.
- **Demo seed data is synthetic.** Some demo events have pre-sold seat counts without matching
  booking documents; this only affects the throwaway demo catalogue. Bookings created through the app
  are fully consistent.
- **Frontend tests.** The backend carries the test burden; the UI was verified with live browser
  flows. Component tests (Testing Library) are the natural next addition.

---

Built for the Incubyte TDD assessment. The project is version-controlled with Git (see `git log`
for the development history; AI-assisted commits carry an OpenCode co-author trailer). A verified
bundle for submission can be produced from the repository root with:

```bash
git bundle create Rishabh-Kumar.bundle --all
git bundle verify Rishabh-Kumar.bundle
```
