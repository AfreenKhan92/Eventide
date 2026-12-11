import { z } from 'zod';
import { MAX_PRICE_CENTS } from '../../domain/money';
import { normalizeCategory, normalizeEventCode } from '../../domain/normalize';
import { parseDateTime, parseRangeBoundary } from '../../domain/time';

const hasAtMostTwoDecimals = (value: number): boolean =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

export const eventCodeSchema = z
  .string()
  .trim()
  .min(3, 'Event code must be at least 3 characters.')
  .max(40, 'Event code must be at most 40 characters.')
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_-]*$/,
    'Event code may contain letters, numbers, hyphens and underscores.',
  )
  .transform(normalizeEventCode);

const nameSchema = z.string().trim().min(2, 'Name must be at least 2 characters.').max(120);
const venueSchema = z.string().trim().min(2, 'Venue must be at least 2 characters.').max(200);
const categorySchema = z
  .string()
  .trim()
  .min(2, 'Category must be at least 2 characters.')
  .max(40)
  .transform(normalizeCategory);
const dateTimeSchema = z
  .string()
  .trim()
  .refine((value) => parseDateTime(value) !== null, 'dateTime must be an ISO-8601 timestamp with a timezone.')
  .transform((value) => parseDateTime(value) as Date);
const priceSchema = z
  .number()
  .finite()
  .min(0, 'Ticket price cannot be negative.')
  .max(MAX_PRICE_CENTS / 100, 'Ticket price is too large.')
  .refine(hasAtMostTwoDecimals, 'Ticket price cannot have more than two decimal places.');
const seatsSchema = z
  .number()
  .int('Seats must be a whole number.')
  .min(0, 'Seats cannot be negative.')
  .max(1_000_000, 'Seats exceed the supported maximum.');

export const createEventSchema = z.object({
  eventCode: eventCodeSchema,
  name: nameSchema,
  venue: venueSchema,
  category: categorySchema,
  dateTime: dateTimeSchema,
  ticketPrice: priceSchema,
  seatsAvailable: seatsSchema,
});

export const updateEventSchema = z
  .object({
    eventCode: eventCodeSchema.optional(),
    name: nameSchema.optional(),
    venue: venueSchema.optional(),
    category: categorySchema.optional(),
    dateTime: dateTimeSchema.optional(),
    ticketPrice: priceSchema.optional(),
    seatsAvailable: seatsSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one updatable field is required.',
  });

const optionalText = (max: number) => z.string().trim().max(max).optional();
const boundarySchema = (edge: 'from' | 'to') =>
  z
    .string()
    .trim()
    .refine(
      (value) => parseRangeBoundary(value, edge) !== null,
      `${edge} must be a calendar date or an ISO-8601 timestamp with a timezone.`,
    )
    .transform((value) => parseRangeBoundary(value, edge) as Date);
const queryMoneySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, 'Price filters must be non-negative with at most two decimals.')
  .transform(Number)
  .refine((value) => value <= MAX_PRICE_CENTS / 100, 'Price filter is too large.')
  .transform((value) => Math.round(value * 100));

export const searchQuerySchema = z
  .object({
    name: optionalText(64),
    venue: optionalText(80),
    category: optionalText(40).transform((value) => (value ? normalizeCategory(value) : value)),
    q: optionalText(64),
    from: boundarySchema('from').optional(),
    to: boundarySchema('to').optional(),
    minPrice: queryMoneySchema.optional(),
    maxPrice: queryMoneySchema.optional(),
    includePast: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => value === 'true'),
  })
  .strict();

export const idParamSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/i, 'The supplied id is not a valid MongoDB ObjectId.'),
});

export const addSeatsSchema = z.object({
  seats: z
    .number()
    .int('Seats must be a whole number.')
    .min(1, 'At least one seat must be added.')
    .max(1_000_000, 'Seats exceed the supported maximum.'),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
