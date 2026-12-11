import mongoose, { Document, Schema, Types } from 'mongoose';
import type { UserRole } from '../domain/types';

export interface UserFields {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserDoc extends UserFields, Document {
  _id: Types.ObjectId;
}

const userSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// The unique index is the race-safe source of truth for account uniqueness.
userSchema.index({ email: 1 }, { unique: true });

export const UserModel = mongoose.model<UserDoc>('User', userSchema);
