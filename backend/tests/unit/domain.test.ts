import jwt from 'jsonwebtoken';
import {
  centsToDecimal,
  decimalToCents,
  MAX_PRICE_CENTS,
  multiplyCents,
} from '../../src/domain/money';
import { normalizeCategory, normalizeEmail, normalizeEventCode } from '../../src/domain/normalize';
import { buildEventSearchFilter, escapeRegExp } from '../../src/domain/search';
import { isUpcoming, parseDateTime, parseRangeBoundary } from '../../src/domain/time';
import { FixedWindowRateLimiter } from '../../src/middleware/rateLimit';
import {
  hashIdempotencyPayload,
  signAccessToken,
  verifyAccessToken,
} from '../../src/modules/auth/token';

const SECRET = 'unit-test-secret-that-is-long-enough-000000';

describe('money', () => {
  it('converts decimal prices to exact cents', () => {
    expect(decimalToCents(19.99)).toBe(1999);
    expect(decimalToCents(0.1 + 0.2)).toBe(30);
    expect(decimalToCents(0)).toBe(0);
    expect(decimalToCents(1_000_000)).toBe(MAX_PRICE_CENTS);
  });

  it('rejects negative values, excess precision and overflow', () => {
    expect(() => decimalToCents(-1)).toThrow();
    expect(() => decimalToCents(1.005)).toThrow();
    expect(() => decimalToCents(1_000_000.01)).toThrow();
    expect(() => decimalToCents(Number.NaN)).toThrow();
  });

  it('formats cents without floating point artefacts', () => {
    expect(centsToDecimal(1999)).toBe(19.99);
    expect(centsToDecimal(30)).toBe(0.3);
  });

  it('multiplies in integer space', () => {
    expect(multiplyCents(4999, 3)).toBe(14_997);
    expect(() => multiplyCents(100_000_000, Number.MAX_SAFE_INTEGER)).toThrow();
  });
});

describe('time boundaries', () => {
  const now = new Date('2026-06-01T12:00:00.000Z');

  it('treats an event starting exactly now as started', () => {
    expect(isUpcoming(new Date(now.getTime() + 1), now)).toBe(true);
    expect(isUpcoming(new Date(now), now)).toBe(false);
    expect(isUpcoming(new Date(now.getTime() - 1), now)).toBe(false);
  });

  it('requires a timezone for event dateTimes', () => {
    expect(parseDateTime('2026-06-01T12:00:00')).toBeNull();
    expect(parseDateTime('2026-06-01T12:00:00Z')?.toISOString()).toBe('2026-06-01T12:00:00.000Z');
    expect(parseDateTime('2026-06-01T17:30:00+05:30')?.toISOString()).toBe('2026-06-01T12:00:00.000Z');
  });

  it('expands calendar-date search bounds to the full UTC day', () => {
    expect(parseRangeBoundary('2026-06-01', 'from')?.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(parseRangeBoundary('2026-06-01', 'to')?.toISOString()).toBe('2026-06-01T23:59:59.999Z');
  });
});

describe('normalization', () => {
  it('normalizes event codes, categories and emails consistently', () => {
    expect(normalizeEventCode('  evt-001  ')).toBe('EVT-001');
    expect(normalizeCategory('  CoNcErT ')).toBe('concert');
    expect(normalizeEmail('  Person@Example.COM ')).toBe('person@example.com');
  });
});

describe('event search filter', () => {
  const now = new Date('2026-06-01T12:00:00.000Z');

  it('escapes regular-expression metacharacters', () => {
    expect(escapeRegExp('(a+)+$')).toBe('\\(a\\+\\)\\+\\$');
    const filter = buildEventSearchFilter({ name: 'a.*', includePast: false, now });
    expect(filter.name).toEqual({ $regex: 'a\\.\\*', $options: 'i' });
  });

  it('ANDs date bounds with the future-only constraint', () => {
    const filter = buildEventSearchFilter({
      from: new Date('2026-06-01T00:00:00.000Z'),
      to: new Date('2026-06-30T23:59:59.999Z'),
      includePast: false,
      now,
    });
    expect(filter.$and).toEqual([
      { dateTime: { $gte: new Date('2026-06-01T00:00:00.000Z') } },
      { dateTime: { $lte: new Date('2026-06-30T23:59:59.999Z') } },
      { dateTime: { $gt: now } },
    ]);
  });

  it('omits the future constraint when past events are explicitly allowed', () => {
    const filter = buildEventSearchFilter({ includePast: true, now });
    expect(filter.$and).toBeUndefined();
  });

  it('builds inclusive price ranges and an escaped OR search', () => {
    const filter = buildEventSearchFilter({
      q: '(gala)+',
      minPriceCents: 1000,
      maxPriceCents: 5000,
      includePast: false,
      now,
    });
    expect(filter.ticketPriceCents).toEqual({ $gte: 1000, $lte: 5000 });
    expect(filter.$or).toEqual([
      { name: { $regex: '\\(gala\\)\\+', $options: 'i' } },
      { venue: { $regex: '\\(gala\\)\\+', $options: 'i' } },
    ]);
  });
});

describe('fixed-window rate limiter', () => {
  it('blocks after the configured maximum and resets after the window', () => {
    const limiter = new FixedWindowRateLimiter(2, 1000);
    expect(limiter.check('ip', 0).allowed).toBe(true);
    expect(limiter.check('ip', 1).allowed).toBe(true);
    expect(limiter.check('ip', 2)).toMatchObject({ allowed: false, retryAfterSeconds: 1 });
    expect(limiter.check('ip', 1001).allowed).toBe(true);
  });

  it('scopes buckets by key', () => {
    const limiter = new FixedWindowRateLimiter(1, 1000);
    expect(limiter.check('a', 0).allowed).toBe(true);
    expect(limiter.check('b', 0).allowed).toBe(true);
    expect(limiter.check('a', 1).allowed).toBe(false);
  });
});

describe('access tokens', () => {
  it('signs and verifies the expected claims', () => {
    const token = signAccessToken({ id: '507f1f77bcf86cd799439011', role: 'user' }, SECRET, '1h');
    const payload = verifyAccessToken(token, SECRET);
    expect(payload.sub).toBe('507f1f77bcf86cd799439011');
    expect(payload.role).toBe('user');
  });

  it('rejects tampered, wrongly signed and wrong-issuer tokens', () => {
    const token = signAccessToken({ id: '507f1f77bcf86cd799439011', role: 'admin' }, SECRET, '1h');
    expect(() => verifyAccessToken(`${token}x`, SECRET)).toThrow();
    expect(() => verifyAccessToken(token, `${SECRET}-other`)).toThrow();

    const wrongIssuer = jwt.sign(
      { sub: '507f1f77bcf86cd799439011', role: 'admin' },
      SECRET,
      { algorithm: 'HS256', issuer: 'someone-else', audience: 'eventide-web', expiresIn: '1h' },
    );
    expect(() => verifyAccessToken(wrongIssuer, SECRET)).toThrow();
  });

  it('hashes idempotency payloads deterministically', () => {
    expect(hashIdempotencyPayload('event-1', 2)).toBe(hashIdempotencyPayload('event-1', 2));
    expect(hashIdempotencyPayload('event-1', 2)).not.toBe(hashIdempotencyPayload('event-1', 3));
    expect(hashIdempotencyPayload('event-1', 2)).not.toBe(hashIdempotencyPayload('event-2', 2));
  });
});
