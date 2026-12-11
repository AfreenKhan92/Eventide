import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Small fixed-window limiter for the two unauthenticated auth endpoints. It is
 * intentionally process-local; a multi-instance deployment should replace it
 * with a shared store.
 */
export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, now = Date.now()): RateLimitResult {
    this.sweep(now);
    const bucket = this.buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (bucket.count >= this.max) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }

    bucket.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private sweep(now: number): void {
    if (this.buckets.size < 10_000) return;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

export function createRateLimitMiddleware(
  limiter: FixedWindowRateLimiter,
  keyFor: (ip: string, body: unknown) => string,
): RequestHandler {
  return (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const result = limiter.check(keyFor(ip, req.body));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      next(
        new AppError(
          429,
          'RATE_LIMITED',
          'Too many authentication attempts. Please try again later.',
        ),
      );
      return;
    }

    next();
  };
}

export function emailRateLimitKey(ip: string, body: unknown): string {
  const email =
    typeof body === 'object' && body !== null && 'email' in body
      ? String((body as { email?: unknown }).email ?? '').toLowerCase()
      : '';
  return `${ip}:${email}`;
}
