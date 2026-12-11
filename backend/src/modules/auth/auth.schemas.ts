import { z } from 'zod';
import { normalizeEmail } from '../../domain/normalize';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be at most 72 characters.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes.');

export const registerSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .email('A valid email address is required.')
    .transform(normalizeEmail),
  password: passwordSchema,
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80).optional(),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .email('A valid email address is required.')
    .transform(normalizeEmail),
  password: z.string().min(1, 'Password is required.').max(200),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
