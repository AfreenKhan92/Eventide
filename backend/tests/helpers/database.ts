import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { BookingModel } from '../../src/models/Booking';
import { EventModel } from '../../src/models/Event';
import { UserModel } from '../../src/models/User';

let replSet: MongoMemoryReplSet | null = null;

/**
 * A one-node replica set is used because booking and cancellation rely on
 * multi-document transactions. This is a real mongod process, not an in-memory
 * stub; it is simply ephemeral for tests.
 */
export async function startTestDatabase(): Promise<void> {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });

  await mongoose.connect(replSet.getUri(), {
    dbName: `eventide_${randomUUID().slice(0, 8)}`,
    serverSelectionTimeoutMS: 30_000,
  });

  await Promise.all([
    UserModel.syncIndexes(),
    EventModel.syncIndexes(),
    BookingModel.syncIndexes(),
  ]);
}

export async function stopTestDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.dropDatabase().catch(() => undefined);
    await mongoose.disconnect();
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}

export async function clearDatabase(): Promise<void> {
  await Promise.all([
    UserModel.deleteMany({}),
    EventModel.deleteMany({}),
    BookingModel.deleteMany({}),
  ]);
}
