import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError';
import { asyncHandler } from '../../middleware/asyncHandler';
import { getValidatedQuery } from '../../middleware/validate';
import type { BookingService } from '../bookings/booking.service';
import type { BookInput } from '../bookings/booking.schemas';
import type { CreateEventInput, SearchQueryInput, UpdateEventInput } from './event.schemas';
import type { EventService } from './event.service';

const IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,128}$/;

function readIdempotencyKey(req: Request): string | undefined {
  const raw = req.header('idempotency-key');
  if (raw === undefined) return undefined;
  const key = raw.trim();
  if (!IDEMPOTENCY_KEY.test(key)) {
    throw new AppError(
      400,
      'INVALID_IDEMPOTENCY_KEY',
      'Idempotency-Key must be 8-128 characters using letters, numbers, dot, underscore, colon or hyphen.',
    );
  }
  return key;
}

export class EventController {
  constructor(
    private readonly events: EventService,
    private readonly bookings: BookingService,
  ) {}

  list = asyncHandler(async (_req: Request, res: Response) => {
    const events = await this.events.listUpcoming();
    res.status(200).json(events);
  });

  adminStats = asyncHandler(async (_req: Request, res: Response) => {
    const stats = await this.events.adminStats();
    res.status(200).json(stats);
  });

  search = asyncHandler(async (req: Request, res: Response) => {
    const query = getValidatedQuery<SearchQueryInput>(req);
    const events = await this.events.search(query, req.user?.role === 'admin');
    res.status(200).json(events);
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const event = await this.events.create(req.body as CreateEventInput);
    res.status(201).json(event);
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const event = await this.events.update(req.params.id as string, req.body as UpdateEventInput);
    res.status(200).json(event);
  });

  remove = asyncHandler(async (req: Request, res: Response) => {
    await this.events.delete(req.params.id as string);
    res.status(204).send();
  });

  addSeats = asyncHandler(async (req: Request, res: Response) => {
    const event = await this.events.addSeats(
      req.params.id as string,
      (req.body as { seats: number }).seats,
    );
    res.status(200).json(event);
  });

  book = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.bookings.book(
      req.params.id as string,
      req.user!.id,
      (req.body as BookInput).tickets,
      readIdempotencyKey(req),
    );
    if (result.replayed) {
      res.setHeader('Idempotency-Replayed', 'true');
    }
    res.status(result.replayed ? 200 : 201).json(result.booking);
  });
}
