import request from 'supertest';
import {
  app,
  authHeader,
  bookTickets,
  createAdmin,
  createEvent,
  eventPayload,
  futureDate,
  pastDate,
  registerUser,
  type TestEvent,
  type TestUser,
} from '../helpers/factory';
import { clearDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';
import { EventModel } from '../../src/models/Event';

let admin: TestUser;
let user: TestUser;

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
});

function dayOf(iso: string): string {
  return iso.slice(0, 10);
}

describe('POST /api/events', () => {
  it('creates an event with normalized code, money and inventory', async () => {
    const payload = eventPayload({
      eventCode: '  neon-001 ',
      name: 'Neon Nights',
      ticketPrice: 49.99,
      seatsAvailable: 120,
    });

    const response = await request(app)
      .post('/api/events')
      .set(authHeader(admin.token))
      .send(payload);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      eventCode: 'NEON-001',
      name: 'Neon Nights',
      venue: payload.venue,
      category: 'concert',
      ticketPrice: 49.99,
      seatsAvailable: 120,
      capacity: 120,
    });
    expect(response.body.id).toEqual(expect.any(String));
    expect(response.body._id).toBeUndefined();
    expect(new Date(response.body.dateTime).toISOString()).toBe(new Date(payload.dateTime).toISOString());
  });

  it('requires authentication and admin role', async () => {
    const payload = eventPayload();
    const anonymous = await request(app).post('/api/events').send(payload);
    const nonAdmin = await request(app)
      .post('/api/events')
      .set(authHeader(user.token))
      .send(payload);

    expect(anonymous.status).toBe(401);
    expect(nonAdmin.status).toBe(403);
    expect(await EventModel.countDocuments()).toBe(0);
  });

  it('rejects a duplicate event code case-insensitively', async () => {
    const first = await createEvent(admin.token, { eventCode: 'SOLAR-01' });
    const duplicate = await request(app)
      .post('/api/events')
      .set(authHeader(admin.token))
      .send(eventPayload({ eventCode: 'solar-01' }));

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('EVENT_CODE_TAKEN');
    expect(await EventModel.countDocuments()).toBe(1);
    expect(first.eventCode).toBe('SOLAR-01');
  });

  it.each([
    ['negative seats', { seatsAvailable: -1 }],
    ['fractional seats', { seatsAvailable: 1.5 }],
    ['excess price precision', { ticketPrice: 1.005 }],
    ['timezone-less date', { dateTime: '2026-06-01T12:00:00' }],
    ['invalid code', { eventCode: 'bad code!' }],
    ['blank name', { name: ' ' }],
  ])('rejects %s with a validation error', async (_label, override) => {
    const response = await request(app)
      .post('/api/events')
      .set(authHeader(admin.token))
      .send({ ...eventPayload(), ...override });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.details?.length).toBeGreaterThan(0);
  });

  it('allows creating a past event so booking rejection can be demonstrated', async () => {
    const created = await createEvent(admin.token, { dateTime: pastDate(2) });
    expect(created.id).toEqual(expect.any(String));

    const list = await request(app).get('/api/events').set(authHeader(user.token));
    expect(list.status).toBe(200);
    expect(list.body).toEqual([]);
  });
});

describe('GET /api/events', () => {
  it('returns only upcoming events, soonest first, as a bare array', async () => {
    const later = await createEvent(admin.token, { name: 'Later', dateTime: futureDate(20) });
    const sooner = await createEvent(admin.token, { name: 'Sooner', dateTime: futureDate(2) });
    await createEvent(admin.token, { name: 'Past', dateTime: pastDate(2) });

    const response = await request(app).get('/api/events').set(authHeader(user.token));

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.map((event: { id: string }) => event.id)).toEqual([sooner.id, later.id]);
  });

  it('requires authentication', async () => {
    const response = await request(app).get('/api/events');
    expect(response.status).toBe(401);
  });
});

describe('GET /api/events/search', () => {
  let concert: TestEvent;
  let conference: TestEvent;
  let sports: TestEvent;
  let past: TestEvent;

  beforeEach(async () => {
    concert = await createEvent(admin.token, {
      eventCode: 'NEON-SEARCH',
      name: 'Neon Nights',
      venue: 'Skyline Arena',
      category: 'concert',
      dateTime: futureDate(5),
      ticketPrice: 50,
    });
    conference = await createEvent(admin.token, {
      eventCode: 'FOUNDERS-01',
      name: 'Founders Summit',
      venue: 'Convention Centre',
      category: 'conference',
      dateTime: futureDate(10),
      ticketPrice: 150,
    });
    sports = await createEvent(admin.token, {
      eventCode: 'DERBY-01',
      name: 'Derby Final',
      venue: 'City Stadium',
      category: 'sports',
      dateTime: futureDate(15),
      ticketPrice: 80,
    });
    past = await createEvent(admin.token, {
      eventCode: 'OLD-GALA',
      name: 'Old Gala',
      venue: 'Skyline Arena',
      category: 'theatre',
      dateTime: pastDate(48),
      ticketPrice: 40,
    });
  });

  it('filters by name, venue, category and a combined query', async () => {
    const byName = await request(app)
      .get('/api/events/search')
      .query({ name: 'neon' })
      .set(authHeader(user.token));
    const byVenue = await request(app)
      .get('/api/events/search')
      .query({ venue: 'SKYLINE' })
      .set(authHeader(user.token));
    const byCategory = await request(app)
      .get('/api/events/search')
      .query({ category: 'CONFERENCE' })
      .set(authHeader(user.token));
    const byText = await request(app)
      .get('/api/events/search')
      .query({ q: 'arena' })
      .set(authHeader(user.token));

    expect(byName.body.map((event: { id: string }) => event.id)).toEqual([concert.id]);
    expect(byVenue.body.map((event: { id: string }) => event.id)).toEqual([concert.id]);
    expect(byCategory.body.map((event: { id: string }) => event.id)).toEqual([conference.id]);
    expect(byText.body.map((event: { id: string }) => event.id)).toEqual([concert.id]);
  });

  it('applies inclusive calendar-date and price ranges', async () => {
    const day = dayOf(concert.dateTime);
    const byDate = await request(app)
      .get('/api/events/search')
      .query({ from: day, to: day })
      .set(authHeader(user.token));
    const byPrice = await request(app)
      .get('/api/events/search')
      .query({ minPrice: 50, maxPrice: 80 })
      .set(authHeader(user.token));

    expect(byDate.body.map((event: { id: string }) => event.id)).toContain(concert.id);
    expect(byDate.body.map((event: { id: string }) => event.id)).not.toContain(conference.id);
    expect(byPrice.body.map((event: { id: string }) => event.id)).toEqual([concert.id, sports.id]);
  });

  it('hides past events by default and allows admins to include them explicitly', async () => {
    const defaultSearch = await request(app)
      .get('/api/events/search')
      .query({ venue: 'Skyline' })
      .set(authHeader(user.token));
    const adminSearch = await request(app)
      .get('/api/events/search')
      .query({ venue: 'Skyline', includePast: 'true' })
      .set(authHeader(admin.token));
    const forbidden = await request(app)
      .get('/api/events/search')
      .query({ includePast: 'true' })
      .set(authHeader(user.token));

    expect(defaultSearch.body.map((event: { id: string }) => event.id)).toEqual([concert.id]);
    expect(adminSearch.body.map((event: { id: string }) => event.id)).toEqual([past.id, concert.id]);
    expect(forbidden.status).toBe(403);
  });

  it('rejects invalid ranges and unknown query parameters', async () => {
    const badDateRange = await request(app)
      .get('/api/events/search')
      .query({ from: futureDate(10), to: futureDate(5) })
      .set(authHeader(user.token));
    const badPriceRange = await request(app)
      .get('/api/events/search')
      .query({ minPrice: 100, maxPrice: 10 })
      .set(authHeader(user.token));
    const badDate = await request(app)
      .get('/api/events/search')
      .query({ from: 'not-a-date' })
      .set(authHeader(user.token));
    const unknown = await request(app)
      .get('/api/events/search')
      .query({ unexpected: 'value' })
      .set(authHeader(user.token));
    const arrayParam = await request(app)
      .get('/api/events/search?name=a&name=b')
      .set(authHeader(user.token));

    expect(badDateRange.status).toBe(400);
    expect(badDateRange.body.code).toBe('INVALID_RANGE');
    expect(badPriceRange.status).toBe(400);
    expect(badPriceRange.body.code).toBe('INVALID_RANGE');
    expect(badDate.status).toBe(400);
    expect(unknown.status).toBe(400);
    expect(arrayParam.status).toBe(400);
  });

  it('treats regular-expression input as literal text', async () => {
    const response = await request(app)
      .get('/api/events/search')
      .query({ name: '(a+)+$' })
      .set(authHeader(user.token));

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it('does not allow NoSQL operator syntax through the query parser', async () => {
    const response = await request(app)
      .get('/api/events/search?category[$ne]=x')
      .set(authHeader(user.token));

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('PUT /api/events/:id', () => {
  it('updates only the supplied fields and normalizes the code', async () => {
    const event = await createEvent(admin.token, { eventCode: 'BEFORE-01', name: 'Before' });

    const response = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({ name: 'After', eventCode: 'after-01', ticketPrice: 75.5 });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      name: 'After',
      eventCode: 'AFTER-01',
      ticketPrice: 75.5,
      venue: event.venue,
      category: event.category,
    });
  });

  it('rejects a duplicate code but permits the same code in another case', async () => {
    const first = await createEvent(admin.token, { eventCode: 'ONE-01' });
    const second = await createEvent(admin.token, { eventCode: 'TWO-01' });

    const duplicate = await request(app)
      .put(`/api/events/${second.id}`)
      .set(authHeader(admin.token))
      .send({ eventCode: 'one-01' });
    const same = await request(app)
      .put(`/api/events/${second.id}`)
      .set(authHeader(admin.token))
      .send({ eventCode: 'two-01' });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('EVENT_CODE_TAKEN');
    expect(same.status).toBe(200);
    expect(same.body.eventCode).toBe('TWO-01');
    expect(first.id).not.toBe(second.id);
  });

  it('recomputes capacity when seatsAvailable is corrected', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 20 });
    const booking = await bookTickets(user.token, event.id, 2);
    expect(booking.status).toBe(201);

    const response = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({ seatsAvailable: 50 });

    expect(response.status).toBe(200);
    expect(response.body.seatsAvailable).toBe(50);
    // 2 confirmed tickets remain valid, so total capacity becomes 52.
    expect(response.body.capacity).toBe(52);
  });

  it('refuses to move an event with confirmed bookings into the past', async () => {
    const event = await createEvent(admin.token);
    await bookTickets(user.token, event.id, 1);

    const response = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({ dateTime: pastDate(1) });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EVENT_HAS_BOOKINGS');
  });

  it('allows moving a booking-free event into the past', async () => {
    const event = await createEvent(admin.token);
    const response = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({ dateTime: pastDate(1) });

    expect(response.status).toBe(200);
  });

  it('rejects empty, unknown-only and operator-shaped bodies', async () => {
    const event = await createEvent(admin.token, { name: 'Original' });

    const empty = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({});
    const unknown = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({ notAField: true });
    const operator = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({ $set: { name: 'Hacked' } });

    expect(empty.status).toBe(400);
    expect(unknown.status).toBe(400);
    expect(operator.status).toBe(400);
    expect((await EventModel.findById(event.id).lean())?.name).toBe('Original');
  });

  it('rejects non-admin users and malformed or absent ids', async () => {
    const event = await createEvent(admin.token);

    const nonAdmin = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(user.token))
      .send({ name: 'Nope' });
    const malformed = await request(app)
      .put('/api/events/not-an-object-id')
      .set(authHeader(admin.token))
      .send({ name: 'Nope' });
    const absent = await request(app)
      .put('/api/events/507f1f77bcf86cd799439011')
      .set(authHeader(admin.token))
      .send({ name: 'Nope' });

    expect(nonAdmin.status).toBe(403);
    expect(malformed.status).toBe(400);
    expect(malformed.body.code).toBe('VALIDATION_ERROR');
    expect(absent.status).toBe(404);
  });
});

describe('DELETE /api/events/:id', () => {
  it('deletes an event with no bookings', async () => {
    const event = await createEvent(admin.token);
    const response = await request(app)
      .delete(`/api/events/${event.id}`)
      .set(authHeader(admin.token));

    expect(response.status).toBe(204);
    expect(await EventModel.findById(event.id)).toBeNull();
  });

  it('refuses to delete an event with confirmed bookings, then allows it after cancellation', async () => {
    const event = await createEvent(admin.token);
    const booking = await bookTickets(user.token, event.id, 1);

    const blocked = await request(app)
      .delete(`/api/events/${event.id}`)
      .set(authHeader(admin.token));
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('EVENT_HAS_BOOKINGS');

    const cancelled = await request(app)
      .post(`/api/bookings/${booking.body.id}/cancel`)
      .set(authHeader(user.token));
    expect(cancelled.status).toBe(200);

    const allowed = await request(app)
      .delete(`/api/events/${event.id}`)
      .set(authHeader(admin.token));
    expect(allowed.status).toBe(204);
  });

  it('requires admin role', async () => {
    const event = await createEvent(admin.token);
    const response = await request(app)
      .delete(`/api/events/${event.id}`)
      .set(authHeader(user.token));
    expect(response.status).toBe(403);
  });
});

describe('POST /api/events/:id/add-seats', () => {
  it('adds seats and capacity atomically', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 10 });
    const response = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(admin.token))
      .send({ seats: 50 });

    expect(response.status).toBe(200);
    expect(response.body.seatsAvailable).toBe(60);
    expect(response.body.capacity).toBe(60);
  });

  it.each([
    ['zero', 0],
    ['negative', -5],
    ['fractional', 1.5],
    ['string', '10'],
  ])('rejects %s seat increments', async (_label, seats) => {
    const event = await createEvent(admin.token, { seatsAvailable: 10 });
    const response = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(admin.token))
      .send({ seats });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('enforces the maximum capacity', async () => {
    const event = await createEvent(admin.token, { seatsAvailable: 1_000_000 });
    const response = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(admin.token))
      .send({ seats: 1 });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('SEAT_LIMIT_EXCEEDED');
  });

  it('requires admin role', async () => {
    const event = await createEvent(admin.token);
    const response = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(user.token))
      .send({ seats: 5 });
    expect(response.status).toBe(403);
  });
});
