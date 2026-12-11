import { z } from 'zod';

export const bookSchema = z.object({
  tickets: z
    .number()
    .int('Tickets must be a whole number.')
    .min(1, 'At least one ticket must be booked.')
    .max(1_000_000, 'Ticket count exceeds the supported maximum.'),
});

export type BookInput = z.infer<typeof bookSchema>;
