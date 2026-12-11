# 01 — Design Debate

**Input:** `Event Ticket Booking System Incubyte Assessment.pdf` (4 pages)
**Output:** one agreed contract, written before a line of production code.

---

## Stage 0 — Requirement extraction

The PDF was read page by page and reduced to testable statements. Ambiguities were marked instead of
silently resolved.

### Explicit requirements

| # | Requirement | Source page |
| --- | --- | --- |
| R1 | Users register and log in. | 1 |
| R2 | Authenticated users browse events and book tickets. | 1 |
| R3 | An admin can create, update, and delete events. | 1 |
| R4 | An admin can add seats to an event. | 2 |
| R5 | Events carry a unique code, name, venue, category, date/time, price, and available seats. | 1 |
| R6 | A booking belongs to one user and one event and records the number of tickets. | 2 |
| R7 | Users can view their own bookings and cancel them. | 2 |
| R8 | Cancelling a booking returns its seats to the event. | 2 |
| R9 | A user cannot book more seats than remain. | 2 |
| R10 | A user cannot book a past event. | 2 |
| R11 | Events can be searched/filtered. | 3 |
| R12 | Admin routes must be role-protected. | 3 |
| R13 | Booking must be safe under concurrent requests. | 3 |
| R14 | The solution must be TDD and include tests. | 4 |

### Ambiguities flagged

| # | Ambiguity | Why it matters |
| --- | --- | --- |
| A1 | "Events (Protected)" — is reading protected, or only mutation? | Changes every frontend route and every test. |
| A2 | What should a non-owner see when cancelling someone else's booking? | Leaks booking existence if handled carelessly. |
| A3 | Can an event be deleted while it has bookings? | Orphan bookings vs. refused deletion. |
| A4 | Is `seatsAvailable` editable directly, and what happens to `capacity`? | Refund arithmetic can exceed inventory. |
| A5 | Should lists exclude past events by default? | Changes the meaning of "all events". |
| A6 | Does a failed/retried booking create duplicates? | Mobile retries are normal; duplicates are unacceptable. |
| A7 | Is pagination required? | The PDF lists filters but never mentions pages. |
| A8 | Can an admin create an event in the past? | Conflicts with R10 and with admin corrections. |
| A9 | What does `PUT` mean — full replacement or partial update? | A full replace would erase omitted fields. |

---

## Stage 1 — Three independent reviews

Each reviewer received the same brief and was told not to assume the others' conclusions.

> **Shared prompt**
>
> You are reviewing the Event Ticket Booking System kata. Produce the contract you would defend.
> Cover: data model, endpoint surface, status codes, validation, authorisation, concurrency, and the
> tests that prove each rule. Read the PDF literally. Where it is silent, choose the least surprising
> behaviour and say why. Do not write code yet. Call out anything another reasonable reviewer would
> decide differently.

---

### Reviewer A — API & domain

**Opening position**

> The domain is small but the invariants are not. A booking is a financial reservation: it must
> snapshot the price it was sold at, because the admin can change the event price later. Money should
> never be stored as a float. Store integer cents and convert at the edge.
>
> The API should be boring and predictable:
>
> | Method | Path | Access | Purpose |
> | --- | --- | --- | --- |
> | POST | `/api/auth/register` | public | Create a member account |
> | POST | `/api/auth/login` | public | Issue a JWT |
> | GET | `/api/auth/me` | authenticated | Current user |
> | GET | `/api/events` | authenticated | Upcoming events |
> | GET | `/api/events/search` | authenticated | Search and filter |
> | POST | `/api/events` | admin | Create |
> | PUT | `/api/events/:id` | admin | Update |
> | DELETE | `/api/events/:id` | admin | Delete |
> | POST | `/api/events/:id/add-seats` | admin | Increase inventory |
> | POST | `/api/events/:id/book` | authenticated | Book tickets |
> | GET | `/api/bookings/me` | authenticated | Own bookings |
> | POST | `/api/bookings/:id/cancel` | authenticated | Cancel own booking |
>
> `GET /api/events` returns upcoming events as a bare array. `search` accepts `name`, `venue`,
> `category`, `q`, `from`, `to`, `minPrice`, and `maxPrice`. No pagination: the brief never asks for
> it, and inventing page envelopes makes the frontend and tests more complex for no requirement.
>
> `PUT` should accept partial fields. The brief says "update", not "replace". A full replacement
> would let a client accidentally null out the price by omitting it.
>
> Every response needs a stable error envelope. I propose `{ message, code, details?, requestId? }`.
> Status codes: `400` validation, `401` unauthenticated, `403` wrong role, `404` missing, `409`
> domain conflict, `201` create, `204` delete.
>
> Booking must return the booking plus enough event data to render a confirmation without a second
> request. Snapshot `eventCode`, `name`, `venue`, `category`, and `dateTime` on the booking.

**Self-critique**

> I have not said what happens when an admin edits `seatsAvailable`. If I let them set it blindly,
> `capacity` drifts and a later cancellation can refund more seats than the event ever had. I need a
> capacity invariant, and I need Reviewer C to tell me whether it can be enforced atomically.

---

### Reviewer B — Security & abuse

**Opening position**

> Reviewer A's endpoint table is a good start, but it is written as if every caller is honest. Three
> things are wrong or underspecified.
>
> **1. Registration is a privilege-escalation endpoint unless you make it impossible.** The register
> payload must never accept `role`. The server hard-codes `role: 'user'`. Admin creation is a
> deployment concern, not a public API. Bootstrap the first admin from `ADMIN_EMAIL` and
> `ADMIN_PASSWORD` at boot. If that email already belongs to a normal account, **abort** — do not
> silently promote it. Silent promotion turns a misconfiguration into a takeover.
>
> **2. "Protected" is not the same as "admin".** The PDF marks Events as protected and separately says
> admin can mutate. So all event reads require authentication, but only POST/PUT/DELETE/add-seats
> require the admin role. Do not let a member create an event by guessing the route.
>
> **3. The login endpoint is an account oracle.** Unknown email and wrong password must produce the
> identical `401` body. Compare against a fixed dummy bcrypt hash for unknown emails so timing does
> not distinguish them either. Rate-limit login and register by IP **and** email.
>
> Additional requirements:
>
> - JWT must pin `algorithms: ['HS256']`; reject `alg: none`.
> - Re-read the user and role from the database on each request. A token minted before a role change
>   must not keep stale authority.
> - Escape regex metacharacters in `q`, `name`, and `venue`. Otherwise `.*` becomes a free full scan
>   and a denial-of-service primitive.
> - Reject objects where strings are expected. `{"email": {"$ne": null}}` must not reach Mongoose.
> - CORS must be an exact allow-list, not a reflected origin.
> - Error responses must never include stack traces, Mongo errors, or password hashes.
> - Non-owner cancellation must be indistinguishable from a missing booking. Reviewer A's `404` is
>   right for this case, but for the *security* reason, not the REST reason.
> - The booking endpoint needs idempotency. A retried POST must not double-charge inventory.

**Self-critique**

> I am proposing an `Idempotency-Key` header that the PDF never mentions. That is acceptable only if
> the plain `{ tickets }` body still works without it. Otherwise I have changed the contract.

---

### Reviewer C — Concurrency & TDD

**Opening position**

> Both of you are describing a system that is correct when requests arrive one at a time. The PDF
> explicitly requires concurrency safety, so that is the actual problem.
>
> **The database must be a replica set.** Multi-document transactions do not exist on a standalone
> `mongod`. `mongodb-memory-server` must start a one-node `MongoMemoryReplSet`, and the test suite
> must connect to it. If the tests run against a mock, they prove nothing about the invariant.
>
> **Do not read-then-write.** This is the classic lost-update bug:
>
> ```
> read  seatsAvailable = 1
> read  seatsAvailable = 1     // second request
> write seatsAvailable = 0
> write seatsAvailable = 0     // two tickets sold, one seat gone
> ```
>
> The reservation must be a single conditional update:
>
> ```js
> findOneAndUpdate(
>   { _id, dateTime: { $gt: now }, seatsAvailable: { $gte: tickets } },
>   { $inc: { seatsAvailable: -tickets } },
>   { new: true, session }
> )
> ```
>
> If it returns `null`, the request lost the race and must map the failure to a specific `409` code.
> The predicate is the authority; a second read is only for explaining *why* it failed.
>
> Cancellation is the mirror image and needs its own guard:
>
> ```js
> findOneAndUpdate(
>   { _id, $expr: { $lte: [{ $add: ['$seatsAvailable', tickets] }, '$capacity'] } },
>   { $inc: { seatsAvailable: tickets } },
>   { new: true, session }
> )
> ```
>
> That capacity predicate makes a double refund impossible even if the booking state machine has a
> bug. The booking status transition must also be conditional (`status: 'confirmed'`), so two
> cancellations cannot both succeed.
>
> **Idempotency has a race too.** Two identical requests can both miss the pre-check, both reserve
> seats, and only one can insert the unique idempotency key. The loser must catch the duplicate-key
> error, re-read the winning booking, and return it. The key must be scoped per user and bound to a
> hash of `{eventId, tickets}`; reusing a key for different payloads is a `409`.
>
> **Delete versus book.** If an admin deletes an event while a booking is in flight, the booking must
> not survive as an orphan. Both operations run in transactions and both touch the event document, so
> the database serialises them. Test it.
>
> **Add-seats versus book.** `$inc` is atomic, but the `MAX_SEATS` guard must be in the predicate, not
> in application code:
>
> ```js
> { $expr: { $lte: [{ $add: ['$capacity', seats] }, MAX_SEATS] } }
> ```
>
> The test plan is non-negotiable:
>
> | Test | Assertion |
> | --- | --- |
> | 20 parallel bookings for 20 seats | Exactly 20 sold; excess gets `409`; inventory never negative |
> | Parallel cancel of one booking | Seats restored exactly once |
> | 10 parallel replays of one key | Exactly one booking document |
> | Book vs. cancel for the last seat | `seatsAvailable + confirmedTickets == capacity` |
> | Add-seats vs. book | No lost increments |
> | Delete vs. book | No orphan booking |
> | Seat correction vs. book | Capacity stays bounded |

**Self-critique**

> Transactions and unique indexes are necessary but not sufficient. I still need a single documented
> invariant so the team can test the *system*, not just individual endpoints:
>
> `seatsAvailable + sum(tickets of confirmed bookings) == capacity`.
>
> Any feature that breaks that equation is wrong, regardless of which endpoint it lives in.

---

## Stage 2 — Contradictions and resolutions

The reviewers did not agree. These are the actual fault lines and how they were closed.

### C1 — Non-owner cancellation: `403` or `404`?

- **A:** `403` is semantically accurate; the booking exists but you may not touch it.
- **B:** `403` confirms the booking id exists. That is an enumeration oracle.
- **C:** Either status is safe if the transaction is correct; this is a product/security call.
- **Resolution:** `404 BOOKING_NOT_FOUND` for both missing and foreign bookings. Add a code comment
  explaining that the ambiguity is deliberate. Test both paths and assert identical responses.

### C2 — Should all events require authentication?

- **A:** Reads should be public; it makes the landing page simpler.
- **B:** The PDF says "Events (Protected)". Public reads contradict the source.
- **C:** Auth middleware on reads also gives the tests a clean way to prove the group is protected.
- **Resolution:** `router.use(requireAuth)` on the entire events router. Reads require a session;
  mutations additionally require `admin`. This is the literal reading of the PDF.

### C3 — Pagination

- **A:** Bare arrays; no requirement.
- **B:** Unbounded arrays are a memory/abuse risk.
- **C:** Pagination would complicate every concurrency test and the frontend for no stated need.
- **Resolution:** Bare arrays, but bound the damage elsewhere: `maxTimeMS(2000)` on search, strict
  query schemas, and escaped regex. Document "no pagination" as a deliberate limitation. Adding page
  envelopes later would be a breaking API change; that is accepted rather than pre-building an
  unrequested abstraction.

### C4 — `PUT` semantics

- **A:** Partial update is friendlier and matches "update".
- **B:** Partial updates are fine, but the server must never accept `capacity`, `seatsAvailable`
  semantics, `createdAt`, or `role` from the client.
- **C:** A partial update of `seatsAvailable` still needs the capacity invariant.
- **Resolution:** `PUT` accepts any subset of `{eventCode, name, venue, category, dateTime,
  ticketPrice, seatsAvailable}`. Unknown/read-only keys are stripped by the schema. When
  `seatsAvailable` changes, `capacity` is re-derived as `seatsAvailable + confirmedTickets`.

### C5 — Capacity semantics

- **A:** `capacity` is just the initial seat count; expose it read-only.
- **C:** If it is "initial", it becomes a lie after add-seats. If it is "total sellable", it must move
  with add-seats and corrections.
- **B:** Whatever it means, a refund must never push availability above it.
- **Resolution:** `capacity` = total sellable inventory, read-only in the API, incremented by
  add-seats, re-derived on correction, and used as the refund ceiling. The invariant is
  `seatsAvailable + confirmedTickets == capacity`.

### C6 — Deleting an event with bookings

- **A:** `409`; deleting would orphan bookings and destroy history.
- **B:** If you must delete, delete the bookings too — but that destroys a user's record.
- **C:** A transaction can delete both, but the product meaning is bad.
- **Resolution:** Refuse with `409 EVENT_HAS_BOOKINGS` while any **confirmed** booking exists.
  Cancelled bookings may remain as history; they no longer consume inventory. Test both the blocked
  and the allowed case.

### C7 — Past events

- **A:** Admin may create a past event for backfill/testing; default lists omit past events.
- **B:** A member must never book or cancel a past event.
- **C:** Both checks belong in the atomic predicates, not only in the service.
- **Resolution:** Creation allows past dates. `GET /api/events` is upcoming-only. `search` excludes
  past events unless an admin passes `includePast=true`; a member passing it gets `403`. Booking and
  cancellation both reject started events with `409 EVENT_STARTED`.

### C8 — Idempotency contract

- **A:** The PDF says `{tickets}`; adding a required header changes the contract.
- **B:** Without idempotency, retries double-book.
- **C:** Make it optional and additive.
- **Resolution:** `Idempotency-Key` is optional. Without it, the endpoint behaves exactly as the PDF
  says. With it, the key is unique per user and bound to a payload hash. A replay returns the
  original booking; a mismatched payload returns `409 IDEMPOTENCY_CONFLICT`.

### C9 — Money representation

- **A:** Integer cents internally, decimal numbers in JSON.
- **B:** Validate precision strictly; reject `19.999`.
- **C:** Use the same conversion in tests so arithmetic is exact.
- **Resolution:** `ticketPriceCents` and `totalPriceCents` are integers. The API accepts/exposes
  decimals with at most two places. `multiplyCents` guards overflow.

### C10 — Admin bootstrap

- **A:** Seed an admin from environment variables.
- **B:** Never promote an existing account; abort boot if the email is taken by a non-admin.
- **C:** Handle the create race: if another instance wins, verify the winner is an admin.
- **Resolution:** `ensureAdmin` creates only when absent, throws on a non-admin collision, and
  re-checks after a duplicate-key race.

---

## Stage 3 — Synthesised contract

### Data model

```
User
  _id, name, email (unique, lowercased), passwordHash, role: 'user' | 'admin', timestamps

Event
  _id, eventCode (unique, uppercase), name, venue, category (lowercase),
  dateTime, ticketPriceCents, seatsAvailable, capacity, timestamps
  index: { dateTime: 1, _id: 1 }
  index: { category: 1, dateTime: 1 }

Booking
  _id, user, event, eventSnapshot { eventCode, name, venue, category, dateTime },
  tickets, unitPriceCents, totalPriceCents, status: 'confirmed' | 'cancelled',
  bookedAt, cancelledAt?, idempotencyKey?, idempotencyHash?
  unique partial index: { user: 1, idempotencyKey: 1 } where idempotencyKey exists
  index: { user: 1, bookedAt: -1 }
```

### Invariants

1. `seatsAvailable >= 0` at all times.
2. `seatsAvailable + confirmedTickets == capacity`.
3. A booking's price fields never change after creation.
4. A cancelled booking releases its seats exactly once.
5. `eventCode` is unique; duplicate creation is a `409`.
6. One `(user, Idempotency-Key)` maps to at most one booking.

### Status-code map

| Situation | Status | Code |
| --- | --- | --- |
| Validation failure | 400 | `VALIDATION_ERROR` |
| Bad credentials | 401 | `INVALID_CREDENTIALS` |
| Missing/expired token | 401 | `UNAUTHENTICATED` |
| Member on admin route | 403 | `FORBIDDEN` |
| Member requests past events | 403 | `FORBIDDEN` |
| Missing event/booking | 404 | `NOT_FOUND` / `BOOKING_NOT_FOUND` |
| Duplicate event code | 409 | `EVENT_CODE_TAKEN` |
| Not enough seats | 409 | `INSUFFICIENT_SEATS` |
| Event already started | 409 | `EVENT_STARTED` |
| Already cancelled | 409 | `ALREADY_CANCELLED` |
| Event has confirmed bookings | 409 | `EVENT_HAS_BOOKINGS` |
| Idempotency key reused differently | 409 | `IDEMPOTENCY_CONFLICT` |
| Seat maximum exceeded | 400 | `SEAT_LIMIT_EXCEEDED` |

### Definition of done

- Every row above has at least one executable test.
- The concurrency suite runs against a real replica set, not a mock.
- A member cannot reach any admin mutation.
- `seatsAvailable + confirmedTickets == capacity` holds after every race test.
- Both production builds are clean.
- A live browser run exercises the full member and admin journeys.

---

## Stage 4 — Risk register carried into implementation

| Risk | Mitigation | Proof |
| --- | --- | --- |
| Lost update on booking | Atomic conditional `$inc` | 20-parallel booking test |
| Double refund | Capacity predicate + conditional status | Parallel cancel test |
| Duplicate booking on retry | Unique partial idempotency index | 10-parallel replay test |
| Orphan booking after delete | Transaction + confirmed-booking guard | Delete-vs-book test |
| Role escalation via register | Role hard-coded server-side | Auth test |
| Admin silently promoted | Boot aborts on non-admin collision | Bootstrap test |
| NoSQL injection | Strict Zod + `query parser: simple` | Security test |
| Regex DoS | Escape user regex input | Unit test |
| Token forgery | Pinned HS256 + DB role re-read | Security test |
| Price drift | Snapshot price on booking | Booking snapshot test |
| Inventory drift on edit | Re-derive capacity from confirmed tickets | Update test |
| Error leakage | Central handler + coded envelope | Security test |
