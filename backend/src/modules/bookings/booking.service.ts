import { Types } from 'mongoose';
import { asDuplicateKeyError } from '../../db/errors';
import type { TransactionRunner } from '../../db/transaction';
import type { Clock } from '../../domain/clock';
import { multiplyCents } from '../../domain/money';
import { isUpcoming } from '../../domain/time';
import type { BookingDto } from '../../domain/types';
import { AppError, conflict, notFound } from '../../errors/AppError';
import { toBookingDto } from '../../utils/dto';
import type { BookingRepository } from './booking.repository';
import { hashIdempotencyPayload } from '../auth/token';
import type { EventRepository } from '../events/event.repository';

export interface BookResult {
  booking: BookingDto;
  replayed: boolean;
}

export class BookingService {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly events: EventRepository,
    private readonly transaction: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async book(
    eventId: string,
    userId: string,
    tickets: number,
    idempotencyKey?: string,
  ): Promise<BookResult> {
    const idempotencyHash = idempotencyKey
      ? hashIdempotencyPayload(eventId, tickets)
      : undefined;

    if (idempotencyKey) {
      const replay = await this.replayIfPresent(userId, idempotencyKey, idempotencyHash as string);
      if (replay) return replay;
    }

    try {
      return await this.transaction(async (session) => {
        const event = await this.events.findById(eventId, session);
        if (!event) {
          throw notFound('Event not found.');
        }

        const now = this.clock.now();
        if (!isUpcoming(event.dateTime, now)) {
          throw conflict('EVENT_STARTED', 'This event has already started and can no longer be booked.');
        }
        if (event.seatsAvailable < tickets) {
          throw conflict(
            'INSUFFICIENT_SEATS',
            `Only ${event.seatsAvailable} seat(s) remain for this event.`,
          );
        }

        const reserved = await this.events.reserveSeats(eventId, tickets, now, session);
        if (!reserved) {
          // The predicate is authoritative. Read again only to explain why it
          // failed (deleted, started, or sold out).
          const latest = await this.events.findById(eventId, session);
          if (!latest) throw notFound('Event not found.');
          if (!isUpcoming(latest.dateTime, now)) {
            throw conflict('EVENT_STARTED', 'This event has already started and can no longer be booked.');
          }
          throw conflict('INSUFFICIENT_SEATS', 'There are not enough seats available for this booking.');
        }

        let totalPriceCents: number;
        try {
          totalPriceCents = multiplyCents(event.ticketPriceCents, tickets);
        } catch {
          throw new AppError(400, 'INVALID_TOTAL', 'The booking total is outside the supported range.');
        }

        const booking = await this.bookings.create(
          {
            user: new Types.ObjectId(userId),
            event: new Types.ObjectId(eventId),
            eventSnapshot: {
              eventCode: event.eventCode,
              name: event.name,
              venue: event.venue,
              category: event.category,
              dateTime: event.dateTime,
            },
            tickets,
            unitPriceCents: event.ticketPriceCents,
            totalPriceCents,
            status: 'confirmed',
            bookedAt: now,
            ...(idempotencyKey ? { idempotencyKey, idempotencyHash } : {}),
          },
          session,
        );

        return { booking: toBookingDto(booking), replayed: false };
      });
    } catch (error) {
      const duplicate = asDuplicateKeyError(error);
      if (duplicate && idempotencyKey) {
        const replay = await this.replayIfPresent(userId, idempotencyKey, idempotencyHash as string);
        if (replay) return replay;
        throw conflict('IDEMPOTENCY_CONFLICT', 'That Idempotency-Key is already in use.');
      }
      throw error;
    }
  }

  async myBookings(userId: string): Promise<BookingDto[]> {
    const bookings = await this.bookings.findByUser(userId);
    return bookings.map(toBookingDto);
  }

  async cancel(bookingId: string, userId: string): Promise<BookingDto> {
    return this.transaction(async (session) => {
      const booking = await this.bookings.findById(bookingId, session);
      if (!booking || booking.userId !== userId) {
        // Deliberately 404 for both cases: booking existence is not exposed to
        // other users.
        throw notFound('Booking not found.');
      }
      if (booking.status === 'cancelled') {
        throw conflict('ALREADY_CANCELLED', 'This booking has already been cancelled.');
      }

      const event = await this.events.findById(booking.eventId, session);
      if (!event) {
        throw conflict('EVENT_UNAVAILABLE', 'The event for this booking is no longer available.');
      }
      if (!isUpcoming(event.dateTime, this.clock.now())) {
        throw conflict('EVENT_STARTED', 'This event has already started; the booking can no longer be cancelled.');
      }

      const cancelled = await this.bookings.markCancelled(
        bookingId,
        userId,
        this.clock.now(),
        session,
      );
      if (!cancelled) {
        throw conflict('ALREADY_CANCELLED', 'This booking has already been cancelled.');
      }

      const released = await this.events.releaseSeats(booking.eventId, booking.tickets, session);
      if (!released) {
        // Abort the transaction: the booking must not become cancelled while
        // its seats are not returned.
        throw new AppError(500, 'SEAT_RESTORE_FAILED', 'Seat inventory could not be restored.');
      }

      return toBookingDto(cancelled);
    });
  }

  private async replayIfPresent(
    userId: string,
    key: string,
    hash: string,
  ): Promise<BookResult | null> {
    const existing = await this.bookings.findByIdempotency(userId, key);
    if (!existing) return null;
    if (existing.idempotencyHash !== hash) {
      throw conflict('IDEMPOTENCY_CONFLICT', 'That Idempotency-Key was used for a different booking.');
    }
    return { booking: toBookingDto(existing), replayed: true };
  }
}
