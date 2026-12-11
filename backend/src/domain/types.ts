export type UserRole = 'user' | 'admin';
export type BookingStatus = 'confirmed' | 'cancelled';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  passwordHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPriceCents: number;
  seatsAvailable: number;
  capacity: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventSnapshot {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
}

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  eventSnapshot: EventSnapshot;
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt?: Date;
  idempotencyKey?: string;
  idempotencyHash?: string;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface EventDto {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
  capacity: number;
  createdAt: string;
  updatedAt: string;
}

export interface BookingDto {
  id: string;
  userId: string;
  eventId: string;
  event: {
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    dateTime: string;
  };
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt?: string;
}

export interface AuthResult {
  token: string;
  user: UserDto;
}
