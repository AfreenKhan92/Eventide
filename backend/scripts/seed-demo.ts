/**
 * Seeds a rich, deterministic demo catalogue.
 *
 * The script is additive: it upserts by eventCode and never deletes anything,
 * so it is safe to run against a shared development database. Dates are
 * relative to the moment it runs, which keeps the demo looking alive.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { EventModel } from '../src/models/Event';

const HOUR = 60 * 60 * 1000;

interface SeedEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  ticketPriceCents: number;
  capacity: number;
  seatsAvailable: number;
  daysFromNow: number;
  hour: number;
  minute: number;
}

const SEED_EVENTS: SeedEvent[] = [
  {
    eventCode: 'AURORA-26',
    name: 'Neon Skyline — Aurora Live',
    venue: 'Bluebird Rooftop, Chicago',
    category: 'concert',
    ticketPriceCents: 7200,
    capacity: 180,
    seatsAvailable: 143,
    daysFromNow: 3,
    hour: 20,
    minute: 0,
  },
  {
    eventCode: 'FUTURESTACK-26',
    name: 'FutureStack 2026',
    venue: 'Harbor Convention Center, Seattle',
    category: 'conference',
    ticketPriceCents: 24900,
    capacity: 400,
    seatsAvailable: 286,
    daysFromNow: 7,
    hour: 9,
    minute: 30,
  },
  {
    eventCode: 'MIDNIGHT-JAZZ',
    name: 'Midnight Jazz on the Rooftop',
    venue: 'The Skyline Terrace, New York',
    category: 'concert',
    ticketPriceCents: 4900,
    capacity: 120,
    seatsAvailable: 12,
    daysFromNow: 11,
    hour: 21,
    minute: 0,
  },
  {
    eventCode: 'DERBY-NS',
    name: 'City Derby: North vs South',
    venue: 'Union Arena, Portland',
    category: 'sports',
    ticketPriceCents: 3800,
    capacity: 900,
    seatsAvailable: 512,
    daysFromNow: 14,
    hour: 18,
    minute: 45,
  },
  {
    eventCode: 'LAST-LETTER',
    name: 'The Last Letter',
    venue: 'Orpheum Stage, San Francisco',
    category: 'theatre',
    ticketPriceCents: 6500,
    capacity: 220,
    seatsAvailable: 67,
    daysFromNow: 18,
    hour: 19,
    minute: 30,
  },
  {
    eventCode: 'LAUGH-TRACK',
    name: 'Laugh Track Live',
    venue: 'The Underground Club, Austin',
    category: 'comedy',
    ticketPriceCents: 2800,
    capacity: 90,
    seatsAvailable: 0,
    daysFromNow: 21,
    hour: 20,
    minute: 30,
  },
  {
    eventCode: 'CLAY-BASICS',
    name: 'Ceramics for Beginners',
    venue: 'Maker House Studio, Denver',
    category: 'workshop',
    ticketPriceCents: 3500,
    capacity: 16,
    seatsAvailable: 9,
    daysFromNow: 25,
    hour: 11,
    minute: 0,
  },
  {
    eventCode: 'SYMPHONY-STARS',
    name: 'Symphony Under the Stars',
    venue: 'Riverfront Amphitheater, Nashville',
    category: 'concert',
    ticketPriceCents: 8800,
    capacity: 350,
    seatsAvailable: 214,
    daysFromNow: 32,
    hour: 19,
    minute: 0,
  },
  {
    eventCode: 'DEVOPS-DAYS',
    name: 'DevOps Days Midwest',
    venue: 'The Foundry, Minneapolis',
    category: 'conference',
    ticketPriceCents: 19900,
    capacity: 250,
    seatsAvailable: 190,
    daysFromNow: 40,
    hour: 8,
    minute: 30,
  },
  {
    eventCode: 'SPRING-GALA',
    name: 'Spring Gala 2026',
    venue: 'The Grand Hall, Boston',
    category: 'theatre',
    ticketPriceCents: 12000,
    capacity: 300,
    seatsAvailable: 300,
    daysFromNow: -10,
    hour: 19,
    minute: 0,
  },
];

function resolveUri(): string {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  const marker = path.resolve(__dirname, '..', '.demo-mongo-uri');
  if (existsSync(marker)) return readFileSync(marker, 'utf8').trim();
  return 'mongodb://127.0.0.1:27017/eventide';
}

function dateFor(seed: SeedEvent): Date {
  const date = new Date(Date.now() + seed.daysFromNow * 24 * HOUR);
  date.setUTCHours(seed.hour, seed.minute, 0, 0);
  return date;
}

async function main(): Promise<void> {
  const uri = resolveUri();
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 20_000 });
  await EventModel.syncIndexes();

  const now = new Date();
  const operations = SEED_EVENTS.map((seed) => ({
    updateOne: {
      filter: { eventCode: seed.eventCode },
      update: {
        $set: {
          name: seed.name,
          venue: seed.venue,
          category: seed.category,
          dateTime: dateFor(seed),
          ticketPriceCents: seed.ticketPriceCents,
          seatsAvailable: seed.seatsAvailable,
          capacity: seed.capacity,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      upsert: true,
    },
  }));

  const result = await EventModel.bulkWrite(operations, { ordered: false });
  // eslint-disable-next-line no-console
  console.log(
    `[seed] ${SEED_EVENTS.length} demo events ready ` +
      `(inserted ${result.upsertedCount}, updated ${result.modifiedCount}).`,
  );
  // eslint-disable-next-line no-console
  console.log(`[seed] database: ${uri}`);
  await mongoose.disconnect();
}

void main().catch((error: unknown) => {
  // eslint-disable-next-line no-console
  console.error('[seed] failed', error);
  process.exit(1);
});
