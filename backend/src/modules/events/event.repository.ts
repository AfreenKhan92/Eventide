import { Types, type ClientSession, type FilterQuery, type UpdateQuery } from 'mongoose';
import type { EventDoc, EventFields } from '../../models/Event';
import { EventModel } from '../../models/Event';
import type { EventRecord } from '../../domain/types';
import { MAX_SEATS } from '../../domain/money';

export interface CreateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPriceCents: number;
  seatsAvailable: number;
  capacity: number;
}

export interface EventRepository {
  create(data: CreateEventData): Promise<EventRecord>;
  findById(id: string, session?: ClientSession): Promise<EventRecord | null>;
  findByCode(eventCode: string, session?: ClientSession): Promise<EventRecord | null>;
  findAll(): Promise<EventRecord[]>;
  findUpcoming(now: Date): Promise<EventRecord[]>;
  search(filter: FilterQuery<EventDoc>): Promise<EventRecord[]>;
  updateById(
    id: string,
    update: UpdateQuery<EventDoc>,
    session?: ClientSession,
  ): Promise<EventRecord | null>;
  reserveSeats(
    id: string,
    tickets: number,
    now: Date,
    session: ClientSession,
  ): Promise<EventRecord | null>;
  releaseSeats(id: string, tickets: number, session: ClientSession): Promise<EventRecord | null>;
  addSeats(id: string, seats: number): Promise<EventRecord | null>;
  deleteById(id: string, session: ClientSession): Promise<boolean>;
}

type EventLean = EventFields & { _id: Types.ObjectId };

function toEventRecord(doc: EventLean): EventRecord {
  return {
    id: doc._id.toString(),
    eventCode: doc.eventCode,
    name: doc.name,
    venue: doc.venue,
    category: doc.category,
    dateTime: doc.dateTime,
    ticketPriceCents: doc.ticketPriceCents,
    seatsAvailable: doc.seatsAvailable,
    capacity: doc.capacity,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongooseEventRepository implements EventRepository {
  async create(data: CreateEventData): Promise<EventRecord> {
    const doc = await EventModel.create(data);
    return toEventRecord(doc.toObject() as EventLean);
  }

  async findById(id: string, session?: ClientSession): Promise<EventRecord | null> {
    const query = EventModel.findById(id);
    if (session) query.session(session);
    const doc = await query.lean<EventLean>().exec();
    return doc ? toEventRecord(doc) : null;
  }

  async findByCode(eventCode: string, session?: ClientSession): Promise<EventRecord | null> {
    const query = EventModel.findOne({ eventCode });
    if (session) query.session(session);
    const doc = await query.lean<EventLean>().exec();
    return doc ? toEventRecord(doc) : null;
  }

  async findAll(): Promise<EventRecord[]> {
    const docs = await EventModel.find({})
      .sort({ dateTime: 1, _id: 1 })
      .lean<EventLean[]>()
      .exec();
    return docs.map(toEventRecord);
  }

  async findUpcoming(now: Date): Promise<EventRecord[]> {
    const docs = await EventModel.find({ dateTime: { $gt: now } })
      .sort({ dateTime: 1, _id: 1 })
      .lean<EventLean[]>()
      .exec();
    return docs.map(toEventRecord);
  }

  async search(filter: FilterQuery<EventDoc>): Promise<EventRecord[]> {
    const docs = await EventModel.find(filter)
      .sort({ dateTime: 1, _id: 1 })
      .maxTimeMS(2_000)
      .lean<EventLean[]>()
      .exec();
    return docs.map(toEventRecord);
  }

  async updateById(
    id: string,
    update: UpdateQuery<EventDoc>,
    session?: ClientSession,
  ): Promise<EventRecord | null> {
    const query = EventModel.findOneAndUpdate({ _id: id }, update, {
      new: true,
      runValidators: true,
    });
    if (session) query.session(session);
    const doc = await query.lean<EventLean>().exec();
    return doc ? toEventRecord(doc) : null;
  }

  async reserveSeats(
    id: string,
    tickets: number,
    now: Date,
    session: ClientSession,
  ): Promise<EventRecord | null> {
    // One atomic predicate does all three checks: exists, not started, enough
    // seats. The decrement happens only if every condition still holds.
    const doc = await EventModel.findOneAndUpdate(
      {
        _id: id,
        dateTime: { $gt: now },
        seatsAvailable: { $gte: tickets },
      },
      { $inc: { seatsAvailable: -tickets } },
      { new: true, session },
    )
      .lean<EventLean>()
      .exec();
    return doc ? toEventRecord(doc) : null;
  }

  async releaseSeats(
    id: string,
    tickets: number,
    session: ClientSession,
  ): Promise<EventRecord | null> {
    // Capacity guard makes a double refund impossible even if a bug slips in.
    const doc = await EventModel.findOneAndUpdate(
      {
        _id: id,
        $expr: { $lte: [{ $add: ['$seatsAvailable', tickets] }, '$capacity'] },
      },
      { $inc: { seatsAvailable: tickets } },
      { new: true, session },
    )
      .lean<EventLean>()
      .exec();
    return doc ? toEventRecord(doc) : null;
  }

  async addSeats(id: string, seats: number): Promise<EventRecord | null> {
    const doc = await EventModel.findOneAndUpdate(
      {
        _id: id,
        $expr: { $lte: [{ $add: ['$capacity', seats] }, MAX_SEATS] },
      },
      { $inc: { seatsAvailable: seats, capacity: seats } },
      { new: true },
    )
      .lean<EventLean>()
      .exec();
    return doc ? toEventRecord(doc) : null;
  }

  async deleteById(id: string, session: ClientSession): Promise<boolean> {
    const result = await EventModel.deleteOne({ _id: id }, { session }).exec();
    return result.deletedCount === 1;
  }
}
