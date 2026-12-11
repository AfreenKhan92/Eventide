import mongoose, { Document, Schema, Types } from 'mongoose';
import type { BookingStatus, EventSnapshot } from '../domain/types';

export interface BookingFields {
  user: Types.ObjectId;
  event: Types.ObjectId;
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

export interface BookingDoc extends BookingFields, Document {
  _id: Types.ObjectId;
}

const bookingSchema = new Schema<BookingDoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    eventSnapshot: {
      eventCode: { type: String, required: true },
      name: { type: String, required: true },
      venue: { type: String, required: true },
      category: { type: String, required: true },
      dateTime: { type: Date, required: true },
    },
    tickets: { type: Number, required: true, min: 1, max: 1_000_000, validate: Number.isSafeInteger },
    unitPriceCents: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    totalPriceCents: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    status: { type: String, enum: ['confirmed', 'cancelled'], required: true, default: 'confirmed' },
    bookedAt: { type: Date, required: true, default: () => new Date() },
    cancelledAt: { type: Date },
    idempotencyKey: { type: String },
    idempotencyHash: { type: String },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

bookingSchema.index({ user: 1, bookedAt: -1 });
bookingSchema.index({ event: 1, status: 1 });
// A retried POST with the same Idempotency-Key must never book twice.
bookingSchema.index(
  { user: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $exists: true } },
    name: 'uniq_user_idempotency',
  },
);

export const BookingModel = mongoose.model<BookingDoc>('Booking', bookingSchema);
