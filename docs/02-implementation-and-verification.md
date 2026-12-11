# 02 — Implementation and Verification

This is the working log after the contract in [`01-design-debate.md`](./01-design-debate.md) was
agreed. It records the build order, the issues that surfaced, and the evidence that closed them.

---

## 1. Build order

The backend was built outside-in so that every layer had a test before the next layer depended on it.

| Step | Work | Gate before moving on |
| --- | --- | --- |
| 1 | Workspace scaffolding, TypeScript config, env schema | `tsc --noEmit` clean |
| 2 | Domain primitives: money, time, normalization, search | Unit tests for cents, boundaries, regex escaping |
| 3 | Models + indexes | Index definitions reviewed against the contract |
| 4 | Auth: register, login, JWT, bootstrap admin | Auth integration tests |
| 5 | Events: CRUD, search, add-seats, capacity invariant | Event integration tests |
| 6 | Bookings: transactional book/cancel/idempotency | Booking integration tests |
| 7 | Concurrency suite | Real replica set; all invariants hold |
| 8 | Security middleware and abuse tests | Headers, CORS, injection, rate limits |
| 9 | Frontend shell, auth, API client | Build passes |
| 10 | Events, bookings, admin pages | Build passes; live flow works |
| 11 | Demo scripts + seeded catalogue | Full browser E2E |
| 12 | Documentation and this transcript | Numbers match a fresh run |

The backend is composed in `backend/src/app.ts`. Repositories, services, the clock, the transaction
runner, and the rate limiter are injected, which is what lets the integration tests run against a real
database without a global singleton.

---

## 2. Implementation notes

### Domain (`backend/src/domain`)

- `money.ts` — integer cents, strict decimal parsing, overflow-safe multiplication.
- `time.ts` — one definition of "upcoming" (`dateTime > now`), used by services and repositories.
- `normalize.ts` — email lowercasing, event-code uppercasing/trimming, category lowercasing.
- `search.ts` — builds the Mongo filter and escapes regex metacharacters.
- `clock.ts` — injectable time source; tests control "now" instead of sleeping.

### Auth (`backend/src/modules/auth`)

- Registration never reads `role` from the body; it writes `user`.
- Login compares against a fixed dummy hash for unknown emails.
- JWTs pin HS256; `requireAuth` re-reads the user so role changes take effect immediately.
- `ensureAdmin` creates the bootstrap admin only when the email is free and refuses to promote an
  existing member. A duplicate-key race is resolved by re-reading and verifying the winner is admin.

### Events (`backend/src/modules/events`)

- Every route on the events router is authenticated; mutations add `requireAdmin`.
- `reserveSeats` is a single conditional update combining existence, not-started, and enough-seats.
- `releaseSeats` includes a capacity ceiling so a double refund cannot exceed inventory.
- `addSeats` puts the `MAX_SEATS` check inside the update predicate.
- `update` re-derives `capacity = seatsAvailable + confirmedTickets` when availability is corrected.
- `delete` refuses while confirmed bookings exist; cancelled bookings may remain as history.

### Bookings (`backend/src/modules/bookings`)

- `book` runs in a transaction: read event, validate, reserve atomically, snapshot price, insert.
- The booking stores `eventSnapshot`, `unitPriceCents`, and `totalPriceCents` at sale time.
- `cancel` runs in a transaction: ownership check, conditional status transition, seat release. If
  the release fails, the transaction aborts so the booking cannot become cancelled without its seats.
- Idempotency is optional. The unique partial index on `(user, idempotencyKey)` is the real guard;
  the preliminary lookup is only a fast path. The duplicate-key loser re-reads and replays.

### Middleware (`backend/src/middleware`)

- `requestContext` assigns a request id used in logs and error envelopes.
- `security` sets defensive headers and an exact-origin CORS allow-list.
- `validate` applies Zod schemas to body, params, and query; `query parser: simple` blocks nested
  operator objects before they reach Mongoose.
- `rateLimit` is a fixed window keyed by IP + email for auth routes.
- `errorHandler` maps `AppError`, Zod, duplicate-key, and cast errors to the coded envelope; unknown
  errors become a generic `500` with a logged request id.

### Frontend (`frontend/src`)

- Plain JSX (no TypeScript), React Router, Tailwind.
- `AuthContext` persists the token and rehydrates `/me` on load.
- `api/client.js` attaches the token and dispatches `eventide:unauthorized` only when a token was
  actually sent, so a failed login is not mistaken for an expired session.
- `useEventSearch` debounces input and aborts stale requests.
- `EventsPage` owns the hero, filters, grid, and booking modal.
- `BookingsPage` shows lifetime stats and cancellation.
- `AdminPage` is the studio: create/edit/add-seats/delete, with metrics.
- `EventFormModal` sends only changed fields on edit, so a partial `PUT` stays partial.
- Route guards redirect guests to `/login` and members away from `/admin`.

---

## 3. Issues surfaced during the build

These are the concrete problems that changed the code, reconstructed from the build log and design
review. They are recorded because each one is guarded by a test or a live check today.

### I1 — Transactions fail on a standalone MongoDB

**Symptom:** booking tests aborted with "Transaction numbers are only allowed on a replica set".
**Cause:** the first test harness started a standalone `mongod`.
**Fix:** switched to a one-node `MongoMemoryReplSet`, waited for the primary, and connected Mongoose
with the replica-set URI. `runInTransaction` uses snapshot reads and majority writes.
**Proof:** the concurrency suite now runs real multi-document transactions.

### I2 — Idempotency replay lost the race

**Symptom:** two parallel requests with the same key both passed the pre-check; one inserted, the
other surfaced a duplicate-key `500`.
**Cause:** the pre-check is not atomic; the unique index is.
**Fix:** catch the duplicate-key error, re-read the winning booking, verify the payload hash, and
return it as a replay. A different payload returns `409 IDEMPOTENCY_CONFLICT`.
**Proof:** 10 parallel replays → one booking document, every response references it.

### I3 — Seat correction could break refunds

**Symptom:** editing an event's `seatsAvailable` without touching `capacity` allowed a later
cancellation to push availability above the original inventory.
**Fix:** `capacity` is re-derived from `seatsAvailable + confirmedTickets` inside the update
transaction, and the result is capped at `MAX_SEATS`.
**Proof:** update tests plus the seat-correction-vs-booking race test.

### I4 — Event deletion could orphan bookings

**Symptom:** deleting an event with confirmed bookings left booking documents pointing at nothing.
**Fix:** the delete transaction sums confirmed tickets and returns `409 EVENT_HAS_BOOKINGS` when any
exist. Cancelled-only history is allowed.
**Proof:** delete-vs-book race test and the event deletion test matrix.

### I5 — Frontend label contradiction

**Symptom:** a sold-out event could display both "Sold out" and an on-sale CTA depending on which
component computed the label.
**Fix:** single source of truth for availability state in the event card/booking modal; sold-out
events show a disabled state and no booking CTA. Admin metric renamed to "Bookable"; hero stat
relabelled "Upcoming events" so it does not imply total inventory.
**Proof:** live browser run with the seeded sold-out event.

### I6 — Failed login looked like an expired session

**Symptom:** a `401` from `/auth/login` triggered the global unauthorized event, which cleared the
session and showed an expiry message.
**Fix:** the API client dispatches `eventide:unauthorized` only when the request actually carried a
token. Login failures stay inline on the form.
**Proof:** manual login with a wrong password; no session-expiry toast.

### I7 — Test timezone drift

**Symptom:** date-boundary tests passed locally and failed intermittently depending on the machine
timezone.
**Fix:** the Jest setup forces `TZ=UTC`, and all "now" values come from the injected clock.
**Proof:** the suite is deterministic across runs.

### I8 — Windows MongoDB binary download

**Symptom:** `mongodb-memory-server` needed a binary and the default download stalled.
**Fix:** used MongoDB 7.0.24, cached it under the user profile, and documented that the first run
needs network access while later runs do not.
**Proof:** clean subsequent runs reuse the cache.

---

## 4. Test growth

| Stage | Suites | Tests | What it proved |
| --- | ---: | ---: | --- |
| Domain only | 1 | 17 | Money, time, normalization, search, tokens, limiter |
| Auth | 2 | 33 | Registration, login, `/me`, bootstrap, token failures |
| Events | 3 | 68 | CRUD, search, validation, update, delete, add-seats |
| Bookings | 4 | 90 | Booking, snapshots, refunds, ownership, idempotency |
| Concurrency | 5 | 97 | Races and invariants |
| Security | 6 | 111 | Headers, CORS, injection, forgery, leakage, rate limits |

The final inventory is 111 tests across 6 suites. Parameterized cases cover the validation edges
that are easy to miss:

- event creation: negative/fractional seats, excess price precision, timezone-less dates, invalid
  codes, blank names;
- add-seats: zero, negative, fractional, string;
- booking: zero, negative, fractional, string, boolean, missing, beyond-available, absurdly large.

---

## 5. Verification log

Commands were run from the repository root. The numbers below match
[`../TEST_REPORT.md`](../TEST_REPORT.md).

### 5.1 Type check

```
npx tsc --noEmit -p backend/tsconfig.json
→ no diagnostics
```

### 5.2 Backend tests

```
npm test --workspace backend

Test Suites: 6 passed, 6 total
Tests:       111 passed, 111 total
Snapshots:   0 total
Time:        ~36 s
```

### 5.3 Coverage

```
npm run test:coverage --workspace backend

Statements 92.48%  (775 / 838)   threshold 80%
Branches   71.42%  (200 / 280)   threshold 70%
Functions  95.45%  (147 / 154)   threshold 80%
Lines      92.77%  (745 / 803)   threshold 80%
```

The remaining uncovered lines are defensive branches: boot failures, test-mode logging, unreachable
`headersSent` handling, and fault-injection-only transaction aborts.

### 5.4 Backend production build

```
npm run build --workspace backend
→ tsc -p tsconfig.build.json, clean
```

### 5.5 Frontend production build

```
npm run build --workspace frontend

59 modules transformed
dist/assets/index-*.js   260.25 kB │ gzip: 76.98 kB
dist/assets/index-*.css   40.82 kB │ gzip:  7.73 kB
→ built successfully
```

### 5.6 Live browser end-to-end

Environment: disposable one-node replica set, seeded catalogue, Express on `:4000`, Vite on `:5173`.

| Flow | Result |
| --- | --- |
| Guest opens `/` | Redirected to `/login` |
| Admin login | `200`; catalogue loaded |
| Catalogue | 9 upcoming events; sold-out badge; seat meters; prices |
| Admin studio | 10 events (9 upcoming + 1 past); metrics render |
| Create event | `201`; card appears; toast |
| Edit event | `200`; capacity re-derived |
| Add seats | `200`; available and capacity both move |
| Delete unbooked event | `204`; row removed |
| Register member | `201`; session persists; no admin nav |
| Book 2 tickets | `201`; confirmation; total `$144` |
| My bookings | 1 confirmed, 2 tickets, `$144` spent |
| Cancel | `200`; status cancelled; stats drop |
| Inventory restore | Availability back to 143 |
| Search "Jazz" | Exactly 1 result |
| Category "sports" | Exactly 1 result; removable chip |
| Reset filters | 9 upcoming events |
| Member opens `/admin` | Redirected to `/events` |
| Unknown route | Eventide 404 page |
| Console | 0 uncaught errors |

At the time of that run, screenshots were not captured: the in-app browser automation reported
`Screenshot needs a visible tab`, so flows were verified through rendered DOM state and network
responses. Screenshots were captured in the final compliance pass with headless Chrome (login,
register, catalogue, booking modal, My Bookings, admin studio) and are embedded in the README under
**Screenshots**.

---

## 6. Security probes that passed

| Probe | Expected | Observed |
| --- | --- | --- |
| Register with `role: "admin"` | Member account | `201`, role `user` |
| Member `POST /api/events` | Forbidden | `403 FORBIDDEN` |
| Member search with `includePast=true` | Forbidden | `403 FORBIDDEN` |
| `alg: none` token | Rejected | `401` |
| Token with forged admin claim | Rejected | `401`; role read from DB |
| `$ne` object in login body | Validation error | `400` |
| Prototype pollution payload | Ignored/stripped | No state change |
| Regex metacharacters in `q` | Literal search | Escaped; no full scan |
| Malformed JSON | `400` | Coded envelope |
| Oversized body | `413` | Rejected at limit |
| Unknown email vs. wrong password | Identical response | Same `401` body |
| Password hash in any response | Absent | Absent |
| CORS from unlisted origin | Blocked | No allow header |
| Rate limit on login | `429` after threshold | Enforced |

---

## 7. Final acceptance checklist

- [x] Register, login, `/me`, and role-based access
- [x] Admin event create, update, delete
- [x] Add seats with a maximum guard
- [x] Search by name, venue, category, free text, date range, and price range
- [x] Book tickets with a price snapshot
- [x] Reject past events and insufficient seats
- [x] My bookings and cancellation
- [x] Seats restored exactly once
- [x] Idempotent retries
- [x] Concurrency invariants proven on a real replica set
- [x] Member cannot reach admin mutations
- [x] Responsive React UI with loading, empty, error, and 404 states
- [x] Both production builds clean
- [x] Tests, coverage, and live E2E documented

**Known gap:** frontend component tests are not included. The backend carries the assessment's TDD
burden; the UI was verified live. Testing Library is the natural next addition.
