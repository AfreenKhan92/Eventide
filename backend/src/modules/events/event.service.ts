import { asDuplicateKeyError } from '../../db/errors';
import type { TransactionRunner } from '../../db/transaction';
import type { Clock } from '../../domain/clock';
import { decimalToCents, MAX_SEATS } from '../../domain/money';
import { normalizeCategory, normalizeEventCode } from '../../domain/normalize';
import { buildEventSearchFilter } from '../../domain/search';
import { isUpcoming } from '../../domain/time';
import type { AdminDashboardStats, EventDto, EventRecord } from '../../domain/types';
import { AppError, badRequest, conflict, notFound } from '../../errors/AppError';
import { toEventDto } from '../../utils/dto';
import type { CreateEventInput, SearchQueryInput, UpdateEventInput } from './event.schemas';
import type { EventRepository } from './event.repository';
import type { BookingRepository } from '../bookings/booking.repository';

export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly bookings: BookingRepository,
    private readonly transaction: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async create(input: CreateEventInput): Promise<EventDto> {
    try {
      const event = await this.events.create({
        eventCode: normalizeEventCode(input.eventCode),
        name: input.name,
        venue: input.venue,
        category: normalizeCategory(input.category),
        dateTime: input.dateTime,
        ticketPriceCents: decimalToCents(input.ticketPrice),
        seatsAvailable: input.seatsAvailable,
        capacity: input.seatsAvailable,
      });
      return toEventDto(event);
    } catch (error) {
      this.rethrowDuplicateCode(error);
      throw error;
    }
  }

  async listUpcoming(): Promise<EventDto[]> {
    const events = await this.events.findUpcoming(this.clock.now());
    return events.map(toEventDto);
  }

  async adminStats(): Promise<AdminDashboardStats> {
    const [events, bookingSummaries] = await Promise.all([
      this.events.findAll(),
      this.bookings.summarizeByEvent(),
    ]);
    const bookingsByEvent = new Map(bookingSummaries.map((summary) => [summary.eventId, summary]));
    const totals = bookingSummaries.reduce(
      (summary, current) => ({
        totalBookings: summary.totalBookings + current.totalBookings,
        confirmedBookings: summary.confirmedBookings + current.confirmedBookings,
        cancelledBookings: summary.cancelledBookings + current.cancelledBookings,
        confirmedTickets: summary.confirmedTickets + current.confirmedTickets,
      }),
      { totalBookings: 0, confirmedBookings: 0, cancelledBookings: 0, confirmedTickets: 0 },
    );

    return {
      summary: {
        totalEvents: events.length,
        ...totals,
        availableSeats: events.reduce((sum, event) => sum + event.seatsAvailable, 0),
        capacity: events.reduce((sum, event) => sum + event.capacity, 0),
      },
      eventStats: events.map((event) => {
        const stats = bookingsByEvent.get(event.id);
        return {
          eventId: event.id,
          eventCode: event.eventCode,
          name: event.name,
          dateTime: event.dateTime.toISOString(),
          seatsAvailable: event.seatsAvailable,
          capacity: event.capacity,
          totalBookings: stats?.totalBookings ?? 0,
          confirmedBookings: stats?.confirmedBookings ?? 0,
          cancelledBookings: stats?.cancelledBookings ?? 0,
          confirmedTickets: stats?.confirmedTickets ?? 0,
        };
      }),
    };
  }

  async search(input: SearchQueryInput, isAdmin: boolean): Promise<EventDto[]> {
    if (input.includePast && !isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'Only administrators may include past events.');
    }
    if (input.from && input.to && input.from.getTime() > input.to.getTime()) {
      throw badRequest('The date range is invalid: from must be before or equal to to.', 'INVALID_RANGE');
    }
    if (
      input.minPrice !== undefined &&
      input.maxPrice !== undefined &&
      input.minPrice > input.maxPrice
    ) {
      throw badRequest('The price range is invalid: minPrice must be less than or equal to maxPrice.', 'INVALID_RANGE');
    }

    const filter = buildEventSearchFilter({
      name: input.name,
      venue: input.venue,
      category: input.category,
      q: input.q,
      from: input.from,
      to: input.to,
      minPriceCents: input.minPrice,
      maxPriceCents: input.maxPrice,
      includePast: input.includePast,
      now: this.clock.now(),
    });

    const events = await this.events.search(filter);
    return events.map(toEventDto);
  }

  async update(id: string, input: UpdateEventInput): Promise<EventDto> {
    const now = this.clock.now();

    try {
      return await this.transaction(async (session) => {
        const existing = await this.events.findById(id, session);
        if (!existing) {
          throw notFound('Event not found.');
        }

        const needsBookingSum = input.dateTime !== undefined || input.seatsAvailable !== undefined;
        const confirmedTickets = needsBookingSum
          ? await this.bookings.sumConfirmedTickets(id, session)
          : 0;

        if (input.dateTime && !isUpcoming(input.dateTime, now) && confirmedTickets > 0) {
          throw conflict(
            'EVENT_HAS_BOOKINGS',
            'An event with confirmed bookings cannot be moved to a past date and time.',
          );
        }

        if (input.eventCode) {
          const normalized = normalizeEventCode(input.eventCode);
          if (normalized !== existing.eventCode) {
            const duplicate = await this.events.findByCode(normalized, session);
            if (duplicate) {
              throw conflict('EVENT_CODE_TAKEN', 'That event code is already in use.');
            }
          }
        }

        const set: Record<string, unknown> = {};
        if (input.eventCode !== undefined) set.eventCode = normalizeEventCode(input.eventCode);
        if (input.name !== undefined) set.name = input.name;
        if (input.venue !== undefined) set.venue = input.venue;
        if (input.category !== undefined) set.category = normalizeCategory(input.category);
        if (input.dateTime !== undefined) set.dateTime = input.dateTime;
        if (input.ticketPrice !== undefined) set.ticketPriceCents = decimalToCents(input.ticketPrice);

        if (input.seatsAvailable !== undefined) {
          // `seatsAvailable` is a live inventory value. Setting it directly is
          // an admin correction; capacity is re-derived so refunds can never
          // exceed the total inventory.
          const nextCapacity = input.seatsAvailable + confirmedTickets;
          if (nextCapacity > MAX_SEATS) {
            throw badRequest('The resulting seat capacity exceeds the supported maximum.', 'SEAT_LIMIT_EXCEEDED');
          }
          set.seatsAvailable = input.seatsAvailable;
          set.capacity = nextCapacity;
        }

        const updated = await this.events.updateById(id, { $set: set }, session);
        if (!updated) {
          throw notFound('Event not found.');
        }
        return toEventDto(updated);
      });
    } catch (error) {
      this.rethrowDuplicateCode(error);
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    await this.transaction(async (session) => {
      const event = await this.events.findById(id, session);
      if (!event) {
        throw notFound('Event not found.');
      }

      const confirmedTickets = await this.bookings.sumConfirmedTickets(id, session);
      if (confirmedTickets > 0) {
        throw conflict(
          'EVENT_HAS_BOOKINGS',
          'This event has confirmed bookings. Cancel them before deleting the event.',
        );
      }

      await this.events.deleteById(id, session);
    });
  }

  async addSeats(id: string, seats: number): Promise<EventDto> {
    const existing = await this.events.findById(id);
    if (!existing) {
      throw notFound('Event not found.');
    }

    const updated = await this.events.addSeats(id, seats);
    if (!updated) {
      throw badRequest('Adding that many seats would exceed the supported maximum.', 'SEAT_LIMIT_EXCEEDED');
    }
    return toEventDto(updated);
  }

  private rethrowDuplicateCode(error: unknown): void {
    const duplicate = asDuplicateKeyError(error);
    if (duplicate && (duplicate.keyPattern?.eventCode || duplicate.keyPattern?.eventcode)) {
      throw conflict('EVENT_CODE_TAKEN', 'That event code is already in use.');
    }
  }
}

export type { EventRecord };
