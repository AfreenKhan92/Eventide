import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app, createAdmin, PASSWORD, registerUser, uniqueEmail } from '../helpers/factory';
import { startTestDatabase, stopTestDatabase, clearDatabase } from '../helpers/database';
import { UserModel } from '../../src/models/User';
import type { AuthService } from '../../src/modules/auth/auth.service';

const SECRET = process.env.JWT_SECRET as string;

beforeAll(async () => {
  await startTestDatabase();
});

afterAll(async () => {
  await stopTestDatabase();
});

beforeEach(async () => {
  await clearDatabase();
});

describe('POST /api/auth/register', () => {
  it('creates a normal user and returns a token', async () => {
    const email = uniqueEmail();
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada Lovelace', email, password: PASSWORD });

    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({
      email,
      name: 'Ada Lovelace',
      role: 'user',
    });
    expect(response.body.user.id).toEqual(expect.any(String));
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');

    const stored = await UserModel.findOne({ email }).select('+passwordHash').lean();
    expect(stored?.passwordHash).not.toBe(PASSWORD);
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('ignores a client-supplied role instead of granting admin', async () => {
    const email = uniqueEmail('escalate');
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password: PASSWORD, role: 'admin' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('user');

    const adminAttempt = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${response.body.token}`)
      .send({});
    expect(adminAttempt.status).toBe(403);
  });

  it('rejects a duplicate email regardless of letter case', async () => {
    const email = uniqueEmail('dupe');
    await request(app).post('/api/auth/register').send({ email, password: PASSWORD });

    const duplicate = await request(app)
      .post('/api/auth/register')
      .send({ email: email.toUpperCase(), password: PASSWORD });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('EMAIL_TAKEN');
    expect(JSON.stringify(duplicate.body)).not.toContain('E11000');
    expect(await UserModel.countDocuments({ email })).toBe(1);
  });

  it('validates email and password with field-level details', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'email' }),
        expect.objectContaining({ field: 'password' }),
      ]),
    );
  });

  it('rejects passwords longer than bcrypt can safely handle', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: uniqueEmail(), password: 'a'.repeat(73) });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('defaults a missing display name from the email local part', async () => {
    const email = uniqueEmail('grace');
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password: PASSWORD });

    expect(response.status).toBe(201);
    expect(response.body.user.name).toBe(email.split('@')[0]);
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token for valid credentials', async () => {
    const user = await registerUser();
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password });

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user.id).toBe(user.user.id);
  });

  it('returns the same generic error for an unknown email and a wrong password', async () => {
    const user = await registerUser();

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword1!' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: uniqueEmail('missing'), password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.code).toBe('INVALID_CREDENTIALS');
    expect(unknownEmail.body.code).toBe('INVALID_CREDENTIALS');
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  it('rejects a NoSQL operator object in the email field', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: { $gt: '' }, password: PASSWORD });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user without private fields', async () => {
    const user = await registerUser();
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${user.token}`);

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(user.user.id);
    expect(response.body.user.email).toBe(user.email);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHORIZED');
  });
});

describe('token handling', () => {
  it('rejects a malformed token', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer definitely-not-a-jwt');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHORIZED');
  });

  it('rejects an expired token', async () => {
    const user = await registerUser();
    const expired = jwt.sign(
      { sub: user.user.id, role: 'user' },
      SECRET,
      { algorithm: 'HS256', issuer: 'eventide', audience: 'eventide-web', expiresIn: -1 },
    );

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expired}`);
    expect(response.status).toBe(401);
  });

  it('rejects a deleted user token', async () => {
    const user = await registerUser();
    await UserModel.deleteOne({ _id: user.user.id });

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${user.token}`);
    expect(response.status).toBe(401);
  });

  it('cannot escalate to admin by forging a role claim', async () => {
    const user = await registerUser();
    const forged = jwt.sign(
      { sub: user.user.id, role: 'admin' },
      SECRET,
      { algorithm: 'HS256', issuer: 'eventide', audience: 'eventide-web', expiresIn: '1h' },
    );

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${forged}`)
      .send({
        eventCode: 'FORGED-1',
        name: 'Forged Event',
        venue: 'Nowhere',
        category: 'concert',
        dateTime: new Date(Date.now() + 86_400_000).toISOString(),
        ticketPrice: 10,
        seatsAvailable: 10,
      });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });
});

describe('bootstrap admin seeding', () => {
  it('creates an admin once and refuses to elevate an existing normal account', async () => {
    const authService = app.locals.authService as AuthService;
    const email = uniqueEmail('seed-admin');

    await expect(authService.ensureAdmin(email, 'AdminPass123!')).resolves.toBe('created');
    await expect(authService.ensureAdmin(email, 'AdminPass123!')).resolves.toBe('exists');

    const user = await registerUser();
    await expect(authService.ensureAdmin(user.email, 'AdminPass123!')).rejects.toThrow(
      /Refusing to elevate/,
    );
  });
});
