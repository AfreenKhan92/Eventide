import request from 'supertest';
import {
  app,
  authHeader,
  bookTickets,
  createAdmin,
  createEvent,
  pastDate,
  registerUser,
  type TestEvent,
  type TestUser,
} from '../helpers/factory';
import { clearDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';
import { EventModel } from '../../src/models/Event';
import { BookingModel } from '../../src/models/Booking';

let admin: TestUser;
let user: TestUser;
let otherUser: TestUser;
let event: TestEvent;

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
  event = await createEvent(admin.token, {
    seatsAvailable: 100,
    ticketPrice: 49.99,
    dateTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });
});

async function seatsOf(eventId: string): Promise<number> {
  const doc = await EventModel.findById(eventId).lean();
  return doc?.seatsAvailable as number;
}

describe('POST /api/events/:id/book', () => {
  it('creates a confirmed booking and atomically decrements seats', async () => {
    const response = await bookTickets(user.token, event.id, 2);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      userId: user.user.id,
      eventId: event.id,
      tickets: 2,
      unitPrice: 49.99,
      totalPrice: 99.98,
      status: 'confirmed',
    });
    expect(response.body.id).toEqual(expect.any(String));
    expect(response.body.event).toMatchObject({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
    });
    expect(new Date(response.body.bookedAt).toISOString()).toBe(response.body.bookedAt);
    expect(await seatsOf(event.id)).toBe(98);

    const mine = await request(app)
      .get('/api/bookings/me')
      .set(authHeader(user.token));
    expect(mine.status).toBe(200);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].id).toBe(response.body.id);
  });

  it('keeps the booking-time price snapshot after the event price changes', async () => {
    const first = await bookTickets(user.token, event.id, 2);
    expect(first.status).toBe(201);

    const update = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({ ticketPrice: 120 });
    expect(update.status).toBe(200);

    const mine = await request(app)
      .get('/api/bookings/me')
      .set(authHeader(user.token));
    expect(mine.body[0].unitPrice).toBe(49.99);
    expect(mine.body[0].totalPrice).toBe(99.98);

    const second = await bookTickets(user.token, event.id, 1);
    expect(second.status).toBe(201);
    expect(second.body.unitPrice).toBe(120);
    expect(second.body.totalPrice).toBe(120);
  });

  it.each([
    ['zero', 0, 400],
    ['negative', -1, 400],
    ['fractional', 1.5, 400],
    ['string', '2', 400],
    ['boolean', true, 400],
    ['missing', undefined, 400],
    ['beyond available', 101, 409],
    ['absurdly large', 1_000_000_000, 400],
  ])('rejects %s ticket counts without changing seats', async (_label, tickets, status) => {
    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set(authHeader(user.token))
      .send(tickets === undefined ? {} : { tickets });

    expect(response.status).toBe(status);
    if (status === 409) {
      expect(response.body.code).toBe('INSUFFICIENT_SEATS');
    } else {
      expect(response.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await seatsOf(event.id)).toBe(100);
    expect(await BookingModel.countDocuments()).toBe(0);
  });

  it('rejects a past event with a state conflict and no decrement', async () => {
    const past = await createEvent(admin.token, { dateTime: pastDate(3), seatsAvailable: 10 });
    const response = await bookTickets(user.token, past.id, 1);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EVENT_STARTED');
    expect(await seatsOf(past.id)).toBe(10);
    expect(await BookingModel.countDocuments()).toBe(0);
  });

  it('allows the last seat and rejects the next request', async () => {
    const lastSeat = await createEvent(admin.token, { seatsAvailable: 1 });

    const first = await bookTickets(user.token, lastSeat.id, 1);
    const second = await bookTickets(otherUser.token, lastSeat.id, 1);

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('INSUFFICIENT_SEATS');
    expect(await seatsOf(lastSeat.id)).toBe(0);
  });

  it('rejects a missing event, a malformed id and an unauthenticated request', async () => {
    const missing = await bookTickets(user.token, '507f1f77bcf86cd799439011', 1);
    const malformed = await bookTickets(user.token, 'not-an-id', 1);
    const anonymous = await request(app)
      .post(`/api/events/${event.id}/book`)
      .send({ tickets: 1 });

    expect(missing.status).toBe(404);
    expect(malformed.status).toBe(400);
    expect(anonymous.status).toBe(401);
    expect(await seatsOf(event.id)).toBe(100);
  });

  it('does not expose other users bookings through /bookings/me', async () => {
    await bookTickets(user.token, event.id, 1);

    const mine = await request(app).get('/api/bookings/me').set(authHeader(user.token));
    const others = await request(app).get('/api/bookings/me').set(authHeader(otherUser.token));

    expect(mine.body).toHaveLength(1);
    expect(others.body).toEqual([]);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  it('cancels the owner booking, restores seats exactly once and keeps history', async () => {
    const booking = await bookTickets(user.token, event.id, 3);
    expect(await seatsOf(event.id)).toBe(97);

    const cancelled = await request(app)
      .post(`/api/bookings/${booking.body.id}/cancel`)
      .set(authHeader(user.token));

    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('cancelled');
    expect(cancelled.body.cancelledAt).toEqual(expect.any(String));
    expect(await seatsOf(event.id)).toBe(100);

    const again = await request(app)
      .post(`/api/bookings/${booking.body.id}/cancel`)
      .set(authHeader(user.token));
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_CANCELLED');
    expect(await seatsOf(event.id)).toBe(100);

    const mine = await request(app).get('/api/bookings/me').set(authHeader(user.token));
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].status).toBe('cancelled');
  });

  it('hides another user booking behind 404 and leaves it untouched', async () => {
    const booking = await bookTickets(user.token, event.id, 2);

    const response = await request(app)
      .post(`/api/bookings/${booking.body.id}/cancel`)
      .set(authHeader(otherUser.token));

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
    expect(await seatsOf(event.id)).toBe(98);
    const stored = await BookingModel.findById(booking.body.id).lean();
    expect(stored?.status).toBe('confirmed');
  });

  it('rejects cancellation after the event has started and does not restore seats', async () => {
    const booking = await bookTickets(user.token, event.id, 2);
    await EventModel.updateOne(
      { _id: event.id },
      { $set: { dateTime: new Date(Date.now() - 60_000) } },
    );

    const response = await request(app)
      .post(`/api/bookings/${booking.body.id}/cancel`)
      .set(authHeader(user.token));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EVENT_STARTED');
    expect(await seatsOf(event.id)).toBe(98);
    const stored = await BookingModel.findById(booking.body.id).lean();
    expect(stored?.status).toBe('confirmed');
  });

  it('rejects missing, malformed and unauthenticated cancellations', async () => {
    const booking = await bookTickets(user.token, event.id, 1);

    const missing = await request(app)
      .post('/api/bookings/507f1f77bcf86cd799439011/cancel')
      .set(authHeader(user.token));
    const malformed = await request(app)
      .post('/api/bookings/not-an-id/cancel')
      .set(authHeader(user.token));
    const anonymous = await request(app).post(`/api/bookings/${booking.body.id}/cancel`);

    expect(missing.status).toBe(404);
    expect(malformed.status).toBe(400);
    expect(anonymous.status).toBe(401);
  });
});

describe('Idempotency-Key', () => {
  it('replays the same booking instead of booking twice', async () => {
    const key = 'checkout-attempt-0001';

    const first = await bookTickets(user.token, event.id, 2, key);
    const replay = await bookTickets(user.token, event.id, 2, key);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(200);
    expect(replay.headers['idempotency-replayed']).toBe('true');
    expect(replay.body.id).toBe(first.body.id);
    expect(await seatsOf(event.id)).toBe(98);
    expect(await BookingModel.countDocuments()).toBe(1);
  });

  it('rejects reuse of a key for a different payload without changing seats', async () => {
    const key = 'checkout-attempt-0002';
    await bookTickets(user.token, event.id, 2, key);

    const conflict = await bookTickets(user.token, event.id, 3, key);

    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(await seatsOf(event.id)).toBe(98);
    expect(await BookingModel.countDocuments()).toBe(1);
  });

  it('validates the header format', async () => {
    const response = await bookTickets(user.token, event.id, 1, 'short');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_IDEMPOTENCY_KEY');
    expect(await seatsOf(event.id)).toBe(100);
  });

  it('replays a cancelled booking without re-booking or restoring twice', async () => {
    const key = 'checkout-attempt-0003';
    const first = await bookTickets(user.token, event.id, 2, key);
    await request(app)
      .post(`/api/bookings/${first.body.id}/cancel`)
      .set(authHeader(user.token));
    expect(await seatsOf(event.id)).toBe(100);

    const replay = await bookTickets(user.token, event.id, 2, key);

    expect(replay.status).toBe(200);
    expect(replay.body.id).toBe(first.body.id);
    expect(replay.body.status).toBe('cancelled');
    expect(await seatsOf(event.id)).toBe(100);
  });
});
