import request from 'supertest';
import {
  app,
  authHeader,
  bookTickets,
  createAdmin,
  createEvent,
  registerUser,
  type TestUser,
} from '../helpers/factory';
import { clearDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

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

describe('GET /api/events/admin/stats', () => {
  it('requires an authenticated administrator', async () => {
    const anonymous = await request(app).get('/api/events/admin/stats');
    const member = await request(app)
      .get('/api/events/admin/stats')
      .set(authHeader(user.token));

    expect(anonymous.status).toBe(401);
    expect(member.status).toBe(403);
  });

  it('reports global booking totals and per-event booking and inventory statistics', async () => {
    const firstEvent = await createEvent(admin.token, { seatsAvailable: 10 });
    const secondEvent = await createEvent(admin.token, { seatsAvailable: 4 });
    const cancelledBooking = await bookTickets(user.token, firstEvent.id, 3);
    await bookTickets(user.token, firstEvent.id, 2);
    await bookTickets(otherUser.token, secondEvent.id, 1);

    const cancellation = await request(app)
      .post(`/api/bookings/${cancelledBooking.body.id}/cancel`)
      .set(authHeader(user.token));
    expect(cancellation.status).toBe(200);

    const response = await request(app)
      .get('/api/events/admin/stats')
      .set(authHeader(admin.token));

    expect(response.status).toBe(200);
    expect(response.body.summary).toEqual({
      totalEvents: 2,
      totalBookings: 3,
      confirmedBookings: 2,
      cancelledBookings: 1,
      confirmedTickets: 3,
      availableSeats: 11,
      capacity: 14,
    });

    expect(response.body.eventStats).toHaveLength(2);
    expect(response.body.eventStats).toContainEqual(
      expect.objectContaining({
        eventId: firstEvent.id,
        eventCode: firstEvent.eventCode,
        name: firstEvent.name,
        seatsAvailable: 8,
        capacity: 10,
        totalBookings: 2,
        confirmedBookings: 1,
        cancelledBookings: 1,
        confirmedTickets: 2,
      }),
    );
    expect(response.body.eventStats).toContainEqual(
      expect.objectContaining({
        eventId: secondEvent.id,
        seatsAvailable: 3,
        capacity: 4,
        totalBookings: 1,
        confirmedBookings: 1,
        cancelledBookings: 0,
        confirmedTickets: 1,
      }),
    );
  });
});
