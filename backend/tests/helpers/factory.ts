import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../../src/app';
import { UserModel } from '../../src/models/User';

export const app = createApp({
  authRateLimitMax: 100_000,
  authRateLimitWindowMs: 60_000,
  bcryptRounds: 4,
});

export const PASSWORD = 'Password123!';
export const ADMIN_PASSWORD = 'AdminPass123!';

export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}-${randomUUID().slice(0, 10)}@example.com`;
}

export function uniqueCode(prefix = 'EVT'): string {
  return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

export function futureDate(days = 7): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function pastDate(hours = 2): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

export function authHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

export interface TestUser {
  token: string;
  user: { id: string; name: string; email: string; role: 'user' | 'admin' };
  email: string;
  password: string;
}

export async function registerUser(overrides: Record<string, unknown> = {}): Promise<TestUser> {
  const email = (overrides.email as string | undefined) ?? uniqueEmail();
  const password = (overrides.password as string | undefined) ?? PASSWORD;

  const response = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email, password, ...overrides });

  if (response.status !== 201) {
    throw new Error(`Registration failed: ${response.status} ${JSON.stringify(response.body)}`);
  }

  return {
    token: response.body.token,
    user: response.body.user,
    email,
    password,
  };
}

export async function createAdmin(): Promise<TestUser> {
  const email = uniqueEmail('admin');
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 4);
  const user = await UserModel.create({
    name: 'Test Admin',
    email,
    passwordHash,
    role: 'admin',
  });

  const login = await request(app).post('/api/auth/login').send({ email, password: ADMIN_PASSWORD });
  if (login.status !== 200) {
    throw new Error(`Admin login failed: ${login.status} ${JSON.stringify(login.body)}`);
  }

  return {
    token: login.body.token,
    user: login.body.user,
    email,
    password: ADMIN_PASSWORD,
  };
}

export interface EventOverrides {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: string;
  ticketPrice?: number;
  seatsAvailable?: number;
}

export function eventPayload(overrides: EventOverrides = {}): Required<EventOverrides> {
  return {
    eventCode: uniqueCode(),
    name: 'Midnight Frequency',
    venue: 'The Grand Hall',
    category: 'concert',
    dateTime: futureDate(14),
    ticketPrice: 49.99,
    seatsAvailable: 100,
    ...overrides,
  };
}

export interface TestEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
  capacity: number;
}

export async function createEvent(
  adminToken: string,
  overrides: EventOverrides = {},
): Promise<TestEvent> {
  const response = await request(app)
    .post('/api/events')
    .set(authHeader(adminToken))
    .send(eventPayload(overrides));

  if (response.status !== 201) {
    throw new Error(`Event creation failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body as TestEvent;
}

export async function bookTickets(
  token: string,
  eventId: string,
  tickets: number,
  idempotencyKey?: string,
) {
  const requestBuilder = request(app)
    .post(`/api/events/${eventId}/book`)
    .set(authHeader(token))
    .send({ tickets });
  if (idempotencyKey) requestBuilder.set('Idempotency-Key', idempotencyKey);
  return requestBuilder;
}
