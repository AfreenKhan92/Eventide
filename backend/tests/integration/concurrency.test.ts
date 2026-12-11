import { Types } from 'mongoose';
import request from 'supertest';
import {
  app,
  authHeader,
  bookTickets,
  createAdmin,
  createEvent,
  registerUser,
  type TestEvent,
  type TestUser,
} from '../helpers/factory';
import { clearDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';
import { EventModel } from '../../src/models/Event';
import { BookingModel } from '../../src/models/Booking';

jest.setTimeout(120_000);

let admin: TestUser;
let user: TestUser;
let otherUser: TestUser;

beforeAll(async () => {
  await startTestDatabase();
});

afterAll(async () => {
  await stopTestDatabase();
});

beforeEach(async () => {
  await clearDatabase();
  admin = await createAdmin();
  user = await registerUser();
  otherUser = await registerUser();
});

async function inventory(eventId: string) {
  const eventObjectId = new Types.ObjectId(eventId);
  const event = await EventModel.findById(eventObjectId).lean();
  if (!event) throw new Error(`Event ${eventId} no longer exists.`);

  const confirmed = await BookingModel.aggregate<{ tickets: number }>([
    { $match: { event: eventObjectId, status: 'confirmed' } },
    { $group: { _id: null, tickets: { $sum: '$tickets' } } },
  ]);
  return {
    seatsAvailable: event.seatsAvailable,
    capacity: event.capacity,
    confirmedTickets: confirmed[0]?.tickets ?? 0,
    confirmedCount: await BookingModel.countDocuments({
      event: eventObjectId,
      status: 'confirmed',
    }),
  };
}

function assertInventoryInvariant(
  snapshot: Awaited<ReturnType<typeof inventory>>,
  capacity: number,
) {
  expect(snapshot.capacity).toBe(capacity);
  expect(snapshot.seatsAvailable).toBeGreaterThanOrEqual(0);
  expect(snapshot.seatsAvailable).toBeLessThanOrEqual(snapshot.capacity);
  expect(snapshot.seatsAvailable + snapshot.confirmedTickets).toBe(snapshot.capacity);
}

describe('booking concurrency', () => {
  it('sells exactly the available seats under 20 parallel requests', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 5 });

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        bookTickets(index % 2 === 0 ? user.token : otherUser.token, event.id, 1),
      ),
    );

    const created = responses.filter((response) => response.status === 201);
    const rejected = responses.filter((response) => response.status === 409);

    expect(created).toHaveLength(5);
    expect(rejected).toHaveLength(15);
    expect(rejected.every((response) => response.body.code === 'INSUFFICIENT_SEATS')).toBe(true);
    const snapshot = await inventory(event.id);
    expect(snapshot.seatsAvailable).toBe(0);
    expect(snapshot.confirmedTickets).toBe(5);
    assertInventoryInvariant(snapshot, 5);
  });

  it('serializes parallel cancellations so seats are restored exactly once', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 5 });
    const booking = await bookTickets(user.token, event.id, 3);
    expect(booking.status).toBe(201);

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/bookings/${booking.body.id}/cancel`)
          .set(authHeader(user.token)),
      ),
    );

    const cancelled = responses.filter((response) => response.status === 200);
    const conflicts = responses.filter((response) => response.status === 409);

    expect(cancelled).toHaveLength(1);
    expect(conflicts).toHaveLength(9);
    expect(conflicts.every((response) => response.body.code === 'ALREADY_CANCELLED')).toBe(true);
    const snapshot = await inventory(event.id);
    expect(snapshot.seatsAvailable).toBe(5);
    expect(snapshot.confirmedTickets).toBe(0);
    assertInventoryInvariant(snapshot, 5);
  });

  it('deduplicates 10 parallel requests that share an Idempotency-Key', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 10 });
    const key = 'parallel-checkout-0001';

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => bookTickets(user.token, event.id, 2, key)),
    );

    const created = responses.filter((response) => response.status === 201);
    const replayed = responses.filter((response) => response.status === 200);

    expect(created).toHaveLength(1);
    expect(replayed).toHaveLength(9);
    const ids = new Set(responses.map((response) => response.body.id));
    expect(ids.size).toBe(1);
    const snapshot = await inventory(event.id);
    expect(snapshot.seatsAvailable).toBe(8);
    expect(await BookingModel.countDocuments()).toBe(1);
    assertInventoryInvariant(snapshot, 10);
  });

  it('rejects concurrent reuse of an Idempotency-Key with a different payload', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 10 });
    const key = 'parallel-payload-conflict-0001';

    const responses = await Promise.all([
      bookTickets(user.token, event.id, 2, key),
      bookTickets(user.token, event.id, 3, key),
    ]);

    const created = responses.filter((response) => response.status === 201);
    const conflicts = responses.filter((response) => response.status === 409);

    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.body.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(await BookingModel.countDocuments()).toBe(1);

    const snapshot = await inventory(event.id);
    expect(snapshot.seatsAvailable).toBe(10 - created[0]?.body.tickets);
    expect(snapshot.confirmedTickets).toBe(created[0]?.body.tickets);
    assertInventoryInvariant(snapshot, 10);
  });

  it('keeps the invariant when a booking races a cancellation for the last seat', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 1 });
    const booking = await bookTickets(user.token, event.id, 1);
    expect(booking.status).toBe(201);

    const [cancelResponse, bookResponse] = await Promise.all([
      request(app)
        .post(`/api/bookings/${booking.body.id}/cancel`)
        .set(authHeader(user.token)),
      bookTickets(otherUser.token, event.id, 1),
    ]);

    expect(cancelResponse.status).toBe(200);
    expect([201, 409]).toContain(bookResponse.status);

    const snapshot = await inventory(event.id);
    assertInventoryInvariant(snapshot, 1);
    if (bookResponse.status === 201) {
      expect(snapshot.seatsAvailable).toBe(0);
      expect(snapshot.confirmedTickets).toBe(1);
    } else {
      expect(snapshot.seatsAvailable).toBe(1);
      expect(snapshot.confirmedTickets).toBe(0);
    }
  });

  it('keeps arithmetic exact when add-seats races bookings', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 10 });

    const work: Promise<unknown>[] = [
      ...Array.from({ length: 10 }, () => bookTickets(user.token, event.id, 1)),
      ...Array.from({ length: 5 }, () =>
        request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set(authHeader(admin.token))
          .send({ seats: 2 }),
      ),
    ];

    const results = (await Promise.all(work)) as Array<{ status: number }>;
    expect(results.slice(0, 10).every((result) => result.status === 201)).toBe(true);
    expect(results.slice(10).every((result) => result.status === 200)).toBe(true);

    const snapshot = await inventory(event.id);
    expect(snapshot.capacity).toBe(20);
    expect(snapshot.seatsAvailable).toBe(10);
    expect(snapshot.confirmedTickets).toBe(10);
    assertInventoryInvariant(snapshot, 20);
  });

  it('never leaves an orphan booking when delete races book', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 1 });

    const [deleteResponse, bookResponse] = await Promise.all([
      request(app)
        .delete(`/api/events/${event.id}`)
        .set(authHeader(admin.token)),
      bookTickets(user.token, event.id, 1),
    ]);

    const eventStillExists = await EventModel.exists({ _id: event.id });
    const bookings = await BookingModel.countDocuments({ event: new Types.ObjectId(event.id) });

    if (deleteResponse.status === 204) {
      expect(bookResponse.status).toBe(404);
      expect(eventStillExists).toBeNull();
      expect(bookings).toBe(0);
    } else {
      expect(deleteResponse.status).toBe(409);
      expect(bookResponse.status).toBe(201);
      expect(eventStillExists).not.toBeNull();
      expect(bookings).toBe(1);
      const snapshot = await inventory(event.id);
      assertInventoryInvariant(snapshot, 1);
    }
  });

  it('keeps capacity consistent when an admin seat correction races a booking', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 10 });

    const [updateResponse, bookResponse] = await Promise.all([
      request(app)
        .put(`/api/events/${event.id}`)
        .set(authHeader(admin.token))
        .send({ seatsAvailable: 5 }),
      bookTickets(user.token, event.id, 5),
    ]);

    expect(updateResponse.status).toBe(200);
    expect(bookResponse.status).toBe(201);

    const snapshot = await inventory(event.id);
    expect(snapshot.confirmedTickets).toBe(5);
    expect(snapshot.seatsAvailable + snapshot.confirmedTickets).toBe(snapshot.capacity);
  });
});
