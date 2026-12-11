import mongoose, { Document, Schema, Types } from 'mongoose';

export interface EventFields {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPriceCents: number;
  seatsAvailable: number;
  /** Total seats ever provisioned. Used to prove refunds never exceed inventory. */
  capacity: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventDoc extends EventFields, Document {
  _id: Types.ObjectId;
}

const eventSchema = new Schema<EventDoc>(
  {
    eventCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    venue: { type: String, required: true, trim: true, minlength: 2, maxlength: 200 },
    category: { type: String, required: true, trim: true, lowercase: true, maxlength: 40 },
    dateTime: { type: Date, required: true },
    ticketPriceCents: { type: Number, required: true, min: 0, max: 100_000_000, validate: Number.isSafeInteger },
    seatsAvailable: { type: Number, required: true, min: 0, max: 1_000_000, validate: Number.isSafeInteger },
    capacity: { type: Number, required: true, min: 0, max: 1_000_000, validate: Number.isSafeInteger },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// Uniqueness is enforced by the database, not by a read-then-write check.
eventSchema.index({ eventCode: 1 }, { unique: true });
eventSchema.index({ dateTime: 1, _id: 1 });
eventSchema.index({ category: 1, dateTime: 1 });
eventSchema.index({ ticketPriceCents: 1 });

export const EventModel = mongoose.model<EventDoc>('Event', eventSchema);
