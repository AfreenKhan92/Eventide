import { centsToDecimal } from '../domain/money';
import type { BookingDto, BookingRecord, EventDto, EventRecord, UserDto, UserRecord } from '../domain/types';

export function toUserDto(user: UserRecord): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export function toEventDto(event: EventRecord): EventDto {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    dateTime: event.dateTime.toISOString(),
    ticketPrice: centsToDecimal(event.ticketPriceCents),
    seatsAvailable: event.seatsAvailable,
    capacity: event.capacity,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export function toBookingDto(booking: BookingRecord): BookingDto {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    event: {
      eventCode: booking.eventSnapshot.eventCode,
      name: booking.eventSnapshot.name,
      venue: booking.eventSnapshot.venue,
      category: booking.eventSnapshot.category,
      dateTime: booking.eventSnapshot.dateTime.toISOString(),
    },
    tickets: booking.tickets,
    unitPrice: centsToDecimal(booking.unitPriceCents),
    totalPrice: centsToDecimal(booking.totalPriceCents),
    status: booking.status,
    bookedAt: booking.bookedAt.toISOString(),
    ...(booking.cancelledAt ? { cancelledAt: booking.cancelledAt.toISOString() } : {}),
  };
}
