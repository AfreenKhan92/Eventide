import { Types } from 'mongoose';
import type { UserFields, UserDoc } from '../../models/User';
import { UserModel } from '../../models/User';
import type { UserRecord, UserRole } from '../../domain/types';

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export interface UserRepository {
  findById(id: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  findByEmailWithPassword(email: string): Promise<UserRecord | null>;
  create(data: CreateUserData): Promise<UserRecord>;
}

type UserLean = UserFields & { _id: Types.ObjectId };

function toUserRecord(doc: UserLean): UserRecord {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    passwordHash: doc.passwordHash || undefined,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongooseUserRepository implements UserRepository {
  async findById(id: string): Promise<UserRecord | null> {
    const doc = await UserModel.findById(id).lean<UserLean>().exec();
    return doc ? toUserRecord(doc) : null;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({ email }).lean<UserLean>().exec();
    return doc ? toUserRecord(doc) : null;
  }

  async findByEmailWithPassword(email: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({ email }).select('+passwordHash').lean<UserLean>().exec();
    return doc ? toUserRecord(doc) : null;
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    const doc = await UserModel.create({
      name: data.name,
      email: data.email,
      passwordHash: data.passwordHash,
      role: data.role,
    });
    return toUserRecord(doc.toObject() as UserLean);
  }
}

export type { UserDoc };
