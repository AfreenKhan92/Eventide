import 'dotenv/config';
import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalEmail = z.preprocess(emptyToUndefined, z.string().trim().toLowerCase().email().max(254).optional());
const optionalPassword = z.preprocess(emptyToUndefined, z.string().min(8).max(72).optional());

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),

    // A replica set (Atlas, or a local one-node replica set) is required because
    // booking and cancellation run inside multi-document transactions.
    MONGODB_URI: z.string().trim().min(1).default('mongodb://127.0.0.1:27017/eventide'),

    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters.'),
    JWT_EXPIRES_IN: z.string().trim().min(1).default('1d'),

    CORS_ORIGIN: z.string().trim().default('http://localhost:5173'),

    ADMIN_EMAIL: optionalEmail,
    ADMIN_PASSWORD: optionalPassword,

    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100_000).default(20),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).default(900_000),
  })
  .superRefine((value, ctx) => {
    if ((value.ADMIN_EMAIL && !value.ADMIN_PASSWORD) || (!value.ADMIN_EMAIL && value.ADMIN_PASSWORD)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ADMIN_EMAIL and ADMIN_PASSWORD must be provided together.',
        path: ['ADMIN_EMAIL'],
      });
    }
  });

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n');
  throw new Error(`Invalid environment configuration:\n${details}`);
}

const raw = parsed.data;

export const env = Object.freeze({
  ...raw,
  CORS_ORIGINS: raw.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  isProduction: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
});
