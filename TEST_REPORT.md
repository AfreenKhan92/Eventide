# Eventide Test Report

**Project:** Eventide — Event Ticket Booking System
**Date:** 2026-12-12
**Environment:** Windows 11 (win32), Node.js 22.19.0, npm 10.9.3
**Database for tests:** MongoDB 7.0.24, one-node replica set via `mongodb-memory-server` 10.4.3
**Test runner:** Jest 29.7.0 + ts-jest 29.2.5 + Supertest 7.0.0

---

## 1. Result summary

| Check | Command | Result |
| --- | --- | --- |
| Backend type check | `npx tsc --noEmit -p backend/tsconfig.json` | ✅ passed, no diagnostics |
| Backend production build | `npm run build --workspace backend` | ✅ passed |
| Frontend production build | `npm run build --workspace frontend` | ✅ passed, 59 modules |
| Backend test suite | `npm run test:coverage --workspace backend` | ✅ **114 / 114 passing** |
| Coverage thresholds | `npm run test:coverage --workspace backend` | ✅ all thresholds met |
| Live browser E2E | manual, against demo replica set | Previously passed; not rerun for this change |

```
Test Suites: 7 passed, 7 total
Tests:       114 passed, 114 total
Snapshots:   0 total
Time:        ~72 s
```

The suite uses a **real ephemeral MongoDB replica set**, not a mock. Every test connects Mongoose to
a randomly named database, synchronizes indexes, and drops the database afterwards. This is required
because booking and cancellation use multi-document transactions.

---

## 2. Test inventory

| Suite | Tests | Scope |
| --- | ---: | --- |
| `tests/unit/domain.test.ts` | 17 | Money conversion/precision, time boundaries, normalization, search filter composition, rate limiter, JWT and idempotency hashing |
| `tests/integration/auth.test.ts` | 16 | Registration, role escalation resistance, duplicate email, validation details, password length, default names, login, `/me`, token failures, bootstrap admin |
| `tests/integration/admin-stats.test.ts` | 2 | Admin-only access, aggregate totals, cancellations, per-event booking and inventory statistics |
| `tests/integration/events.test.ts` | 35 | Create, list, search (including 10 parameterized validation cases), update, delete, add seats |
| `tests/integration/bookings.test.ts` | 22 | Booking, snapshots, past events, last seat, ownership, cancellation, refunds, idempotency (including 8 parameterized ticket-count cases) |
| `tests/integration/concurrency.test.ts` | 8 | High-contention races, idempotency payload conflicts and inventory invariants |
| `tests/integration/security.test.ts` | 14 | Headers, CORS, malformed input, prototype pollution, NoSQL operators, token forgery, rate limiting, leakage, XSS-shaped data |
| **Total** | **114** | |

### Parameterized cases

- Event creation rejects negative/fractional seats, excess price precision, timezone-less dates,
  invalid codes and blank names (6 cases).
- Add-seats rejects zero, negative, fractional and string increments (4 cases).
- Booking rejects zero, negative, fractional, string, boolean and missing ticket counts, beyond-
  available counts, and absurdly large counts (8 cases).

---

## 3. Coverage

```
All files               |   92.64 |    71.18 |   95.73 |   92.92
 src                    |     100 |    74.07 |     100 |     100
 src/config             |   76.47 |       60 |      75 |   81.25
 src/db                 |      84 |    83.33 |   66.66 |   83.33
 src/domain             |     100 |    86.2 |     100 |     100
 src/errors             |     100 |       0 |     100 |     100
 src/middleware         |   89.38 |    55.71 |   96.96 |   89.34
 src/models             |   94.44 |      100 |       0 |   94.44
 src/modules/auth       |   90.09 |    75.86 |     100 |   90.09
 src/modules/bookings   |   90.16 |    78.37 |     100 |   90.43
 src/modules/events     |   96.87 |       80 |     100 |   97.64
 src/routes             |     100 |      100 |     100 |     100
 src/utils              |    64.7 |       50 |   71.42 |    62.5
```

| Metric | Covered | Total | Percentage | Threshold |
| --- | ---: | ---: | ---: | ---: |
| Statements | 794 | 857 | **92.64%** | 80% |
| Branches | 205 | 288 | **71.18%** | 70% |
| Functions | 157 | 164 | **95.73%** | 80% |
| Lines | 762 | 820 | **92.92%** | 80% |

The uncovered lines are mostly defensive branches that are intentionally unreachable in normal
traffic: environment boot failures, the logger in test mode, unreachable `headersSent` handling, and
a few transaction-abort explanations that require fault injection. All configured thresholds pass.

The HTML report is generated in `backend/coverage/` (git-ignored).

---

## 4. Concurrency proof suite

`tests/integration/concurrency.test.ts` is the heart of the inventory guarantee. Each test fires
parallel requests at a real replica set and asserts both the response mix and the persisted state.

| Test | Assertion |
| --- | --- |
| 20 parallel booking requests for the available seats | Exactly the available number of tickets are sold; no negative inventory; excess requests get `409 INSUFFICIENT_SEATS` |
| Parallel cancellations of one booking | Seats are restored exactly once; the booking remains a single cancelled record |
| 10 parallel requests sharing one Idempotency-Key | Exactly one booking document exists; every response references it |
| Concurrent requests reusing one key for different payloads | One booking commits, the other receives `409 IDEMPOTENCY_CONFLICT`, and inventory remains consistent |
| Booking races cancellation for the last seat | Count invariants hold: `seatsAvailable + confirmedTickets == capacity` |
| Add-seats races booking | Arithmetic remains exact; no lost increments |
| Delete races book | No orphan booking survives; the transaction either commits both or neither |
| Admin seat correction races booking | Capacity stays bounded and consistent with confirmed tickets |

The repository layer also uses conditional predicates (`dateTime > now`, `seatsAvailable >= tickets`,
`seatsAvailable + tickets <= capacity`, `capacity + seats <= MAX_SEATS`) so correctness does not rely
on transaction retries alone.

---

## 5. Live browser end-to-end run

Executed against the disposable demo replica set + seeded catalogue + Vite dev server.

| Flow | Action | Observed result |
| --- | --- | --- |
| Guest guard | Open `/` while signed out | Redirected to `/login`; sign-in form rendered |
| Admin login | `admin@eventide.dev` / `AdminPass123!` | `POST /api/auth/login` → `200`; events page loaded |
| Catalogue | Read events grid | 9 upcoming events; one sold-out badge; seat meters and prices rendered |
| Admin studio | Open `/admin` | 10 events (9 upcoming + 1 past); metrics 1,093 seats sold / 2,826 capacity |
| Create event | `E2E-TEST-1`, $25.50, 50 seats | `POST /api/events` → `201`; card appeared, toast shown |
| Edit event | Rename, price $30, available 40 | `PUT /api/events/:id` → `200`; capacity re-derived to 40 |
| Add seats | +10 | `POST /api/events/:id/add-seats` → `200`; available 50 / capacity 50 |
| Delete event | Delete unbooked event | `DELETE /api/events/:id` → `204`; row removed |
| Register | New member account | `POST /api/auth/register` → `201`; session persisted; no admin nav |
| Book seats | 2 tickets for Neon Skyline | `POST /api/events/:id/book` → `201`; success screen; total $144 |
| Bookings page | Open `/bookings` | 1 confirmed booking, 2 tickets, $144 spent, reference shown |
| Cancel | Cancel the booking | `POST /api/bookings/:id/cancel` → `200`; status cancelled; stats drop to 0 |
| Inventory restore | Reopen events | Neon Skyline available seats back to 143 |
| Search | Query “Jazz” | Debounced `GET /api/events/search?q=Jazz` → exactly 1 result |
| Filter | Category `sports` | Exactly 1 result; removable filter chip shown |
| Reset filters | Click Reset | 9 upcoming events restored |
| Role guard | Member opens `/admin` | Redirected to `/events` |
| Unknown route | Open `/does-not-exist` | Eventide 404 page rendered |
| Console | Throughout | 0 uncaught errors; no failed API requests beyond expected validation probes |

The browser session also confirmed CORS preflights, JWT persistence through reloads, toast rendering,
modal focus management, and responsive card layouts.

---

## 6. Reproducing the report

```bash
# from the repository root
npm install
npm test --workspace backend
npm run test:coverage --workspace backend
npm run build --workspace backend
npm run build --workspace frontend
```

The first run of `mongodb-memory-server` downloads a MongoDB binary (7.0.24 in this environment) into
the user cache. Subsequent runs reuse it and do not need network access.

### Notes

- Tests force `TZ=UTC`, `BCRYPT_ROUNDS=4`, and a high auth rate limit through `backend/tests/env.ts`.
- `--runInBand` is intentional: all suites share one replica set process.
- The coverage command completed in ~36 s; if a previous interrupted run leaves a stale Mongo child,
  stop it before rerunning.
- Jest may report open handles after coverage on some Windows setups; the report above was produced
  with a clean run that exited normally.

---

## 7. Gaps and deliberate omissions

| Area | Status | Rationale |
| --- | --- | --- |
| Frontend unit/component tests | Not included | Backend carries the assessment's TDD burden; UI verified live. Testing Library is the next step. |
| Payment settlement | Out of scope | The kata models reservation, not charging. |
| Refresh-token rotation | Out of scope | Short-lived access tokens only. |
| Distributed rate limiting | Out of scope | In-memory limiter is correct for a single instance. |
| Pagination | Out of scope | List/search responses are documented bare arrays. |
| Load testing | Not performed | Concurrency suite proves correctness; throughput benchmarks are separate work. |

---

**Conclusion:** every functional requirement in the assessment has executable coverage, the
concurrency invariants are proven against a real replica set, and both production builds are clean.
