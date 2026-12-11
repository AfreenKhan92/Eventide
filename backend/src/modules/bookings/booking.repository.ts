import { Types, type ClientSession } from 'mongoose';
import type { BookingDoc, BookingFields } from '../../models/Booking';
import { BookingModel } from '../../models/Booking';
import type { BookingRecord, BookingStatus, EventSnapshot } from '../../domain/types';

export interface CreateBookingData {
  user: Types.ObjectId;
  event: Types.ObjectId;
  eventSnapshot: EventSnapshot;
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: BookingStatus;
  bookedAt: Date;
  idempotencyKey?: string;
  idempotencyHash?: string;
}

export interface BookingRepository {
  create(data: CreateBookingData, session: ClientSession): Promise<BookingRecord>;
  findById(id: string, session?: ClientSession): Promise<BookingRecord | null>;
  findByUser(userId: string): Promise<BookingRecord[]>;
  findByIdempotency(userId: string, key: string): Promise<BookingRecord | null>;
  markCancelled(
    id: string,
    userId: string,
    cancelledAt: Date,
    session: ClientSession,
  ): Promise<BookingRecord | null>;
  sumConfirmedTickets(eventId: string, session?: ClientSession): Promise<number>;
}

type BookingLean = BookingFields & { _id: Types.ObjectId };

function toBookingRecord(doc: BookingLean): BookingRecord {
  return {
    id: doc._id.toString(),
    userId: doc.user.toString(),
    eventId: doc.event.toString(),
    eventSnapshot: {
      eventCode: doc.eventSnapshot.eventCode,
      name: doc.eventSnapshot.name,
      venue: doc.eventSnapshot.venue,
      category: doc.eventSnapshot.category,
      dateTime: doc.eventSnapshot.dateTime,
    },
    tickets: doc.tickets,
    unitPriceCents: doc.unitPriceCents,
    totalPriceCents: doc.totalPriceCents,
    status: doc.status,
    bookedAt: doc.bookedAt,
    cancelledAt: doc.cancelledAt,
    idempotencyKey: doc.idempotencyKey,
    idempotencyHash: doc.idempotencyHash,
  };
}

export class MongooseBookingRepository implements BookingRepository {
  async create(data: CreateBookingData, session: ClientSession): Promise<BookingRecord> {
    const [doc] = await BookingModel.create([data], { session });
    if (!doc) {
      throw new Error('Booking insert returned no document.');
    }
    return toBookingRecord(doc.toObject() as BookingLean);
  }

  async findById(id: string, session?: ClientSession): Promise<BookingRecord | null> {
    const query = BookingModel.findById(id);
    if (session) query.session(session);
    const doc = await query.lean<BookingLean>().exec();
    return doc ? toBookingRecord(doc) : null;
  }

  async findByUser(userId: string): Promise<BookingRecord[]> {
    const docs = await BookingModel.find({ user: userId })
      .sort({ bookedAt: -1, _id: -1 })
      .lean<BookingLean[]>()
      .exec();
    return docs.map(toBookingRecord);
  }

  async findByIdempotency(userId: string, key: string): Promise<BookingRecord | null> {
    const doc = await BookingModel.findOne({ user: userId, idempotencyKey: key })
      .lean<BookingLean>()
      .exec();
    return doc ? toBookingRecord(doc) : null;
  }

  async markCancelled(
    id: string,
    userId: string,
    cancelledAt: Date,
    session: ClientSession,
  ): Promise<BookingRecord | null> {
    // Ownership and state are part of the filter: the transition is atomic and
    // a second cancellation can never match.
    const doc = await BookingModel.findOneAndUpdate(
      { _id: id, user: userId, status: 'confirmed' },
      { $set: { status: 'cancelled', cancelledAt } },
      { new: true, session },
    )
      .lean<BookingLean>()
      .exec();
    return doc ? toBookingRecord(doc) : null;
  }

  async sumConfirmedTickets(eventId: string, session?: ClientSession): Promise<number> {
    const pipeline = [
      { $match: { event: new Types.ObjectId(eventId), status: 'confirmed' } },
      { $group: { _id: null, tickets: { $sum: '$tickets' } } },
    ];

    const aggregate = BookingModel.aggregate<{ tickets: number }>(pipeline);
    if (session) aggregate.session(session);
    const rows = await aggregate.exec();
    return rows[0]?.tickets ?? 0;
  }
}
