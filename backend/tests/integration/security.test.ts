import request from 'supertest';
import {
  app,
  authHeader,
  createAdmin,
  createEvent,
  PASSWORD,
  registerUser,
  uniqueEmail,
} from '../helpers/factory';
import { clearDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';
import { createApp } from '../../src/app';
import { EventModel } from '../../src/models/Event';
import { UserModel } from '../../src/models/User';

beforeAll(async () => {
  await startTestDatabase();
});

afterAll(async () => {
  await stopTestDatabase();
});

beforeEach(async () => {
  await clearDatabase();
});

describe('transport hardening', () => {
  it('sets defensive response headers and a request id', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['x-request-id']).toEqual(expect.any(String));
    expect(response.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('echoes only allow-listed CORS origins and answers preflight', async () => {
    const allowed = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    const denied = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example');
    const preflight = await request(app)
      .options('/api/events')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-headers']).toContain('Idempotency-Key');
  });

  it('rejects malformed JSON with a client error', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_JSON');
  });

  it('rejects bodies larger than 16kb', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: `${'a'.repeat(20_000)}@example.com`, password: PASSWORD });

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns a JSON envelope for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('ROUTE_NOT_FOUND');
    expect(response.headers['content-type']).toContain('application/json');
  });
});

describe('injection and mass assignment', () => {
  it('does not allow prototype pollution through a JSON body', async () => {
    const email = uniqueEmail('proto');
    const rawBody = `{"email":"${email}","password":"${PASSWORD}","__proto__":{"isAdmin":true},"constructor":{"prototype":{"isAdmin":true}}}`;
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send(rawBody);

    expect(response.status).toBe(201);
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
    expect(response.body.user.role).toBe('user');
  });

  it('does not execute Mongo operator objects in the login body', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password: { $gt: '' } });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('strips privileged fields from event updates', async () => {
    const admin = await createAdmin();
    const user = await registerUser();
    const event = await createEvent(admin.token, { name: 'Original' });

    const response = await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin.token))
      .send({
        name: 'Updated',
        capacity: 999,
        _id: '507f1f77bcf86cd799439011',
        updatedAt: new Date(0).toISOString(),
      });

    expect(response.status).toBe(200);
    expect(response.body.name).toBe('Updated');
    expect(response.body.id).toBe(event.id);
    expect(response.body.capacity).toBe(100);

    const nonAdmin = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(user.token))
      .send({ seats: 10 });
    expect(nonAdmin.status).toBe(403);
  });
});

describe('authentication hardening', () => {
  it('rejects an unsigned alg:none token', async () => {
    const user = await registerUser();
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: user.user.id,
        role: 'admin',
        iss: 'eventide',
        aud: 'eventide-web',
      }),
    ).toString('base64url');

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${header}.${payload}.`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHORIZED');
  });

  it('does not leak storage internals in duplicate-email errors', async () => {
    const user = await registerUser();
    const duplicate = await request(app)
      .post('/api/auth/register')
      .send({ email: user.email, password: PASSWORD });

    const serialized = JSON.stringify(duplicate.body);
    expect(duplicate.status).toBe(409);
    expect(serialized).not.toMatch(/E11000|passwordHash|at .*node_modules|stack/i);
  });

  it('never returns password hashes from authentication responses', async () => {
    const user = await registerUser();
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password });
    const me = await request(app).get('/api/auth/me').set(authHeader(user.token));

    expect(JSON.stringify(login.body)).not.toContain('passwordHash');
    expect(JSON.stringify(me.body)).not.toContain('passwordHash');
    const stored = await UserModel.findOne({ email: user.email }).select('+passwordHash').lean();
    expect(stored?.passwordHash).not.toBe(user.password);
  });

  it('limits repeated failed login attempts', async () => {
    const user = await registerUser();
    const limitedApp = createApp({
      authRateLimitMax: 2,
      authRateLimitWindowMs: 60_000,
      bcryptRounds: 4,
    });

    const first = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword1!' });
    const second = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword1!' });
    const third = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword1!' });

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
    expect(third.status).toBe(429);
    expect(third.body.code).toBe('RATE_LIMITED');
    expect(third.headers['retry-after']).toEqual(expect.any(String));
  });
});

describe('resource authorization', () => {
  it('does not reveal whether another user booking exists', async () => {
    const admin = await createAdmin();
    const owner = await registerUser();
    const stranger = await registerUser();
    const event = await createEvent(admin.token);

    const booking = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set(authHeader(owner.token))
      .send({ tickets: 1 });
    const missing = await request(app)
      .post('/api/bookings/507f1f77bcf86cd799439011/cancel')
      .set(authHeader(stranger.token));
    const idor = await request(app)
      .post(`/api/bookings/${booking.body.id}/cancel`)
      .set(authHeader(stranger.token));

    expect(idor.status).toBe(404);
    expect(idor.body.code).toBe(missing.body.code);
    expect(idor.body.message).toBe(missing.body.message);
    expect(await EventModel.findById(event.id).then((doc) => doc?.seatsAvailable)).toBe(99);
  });

  it('treats an XSS-shaped event name as inert JSON data', async () => {
    const admin = await createAdmin();
    const payload = '<script>alert("xss")</script>';
    const event = await createEvent(admin.token, { name: payload });
    expect(event.name).toBe(payload);

    const list = await request(app).get('/api/events').set(authHeader(admin.token));
    expect(list.status).toBe(200);
    expect(list.headers['content-type']).toContain('application/json');
    expect(list.text).not.toContain('<script>alert');
  });
});
