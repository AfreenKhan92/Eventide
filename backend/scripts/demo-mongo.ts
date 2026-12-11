/**
 * Starts a throwaway single-node MongoDB replica set for local demos.
 *
 * A replica set (not a standalone mongod) is required because bookings and
 * cancellations run in multi-document transactions. The URI is written to
 * backend/.demo-mongo-uri so the seed script and server can find it without
 * copying secrets around. Press Ctrl+C to stop and clean up.
 */
import { unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const marker = path.resolve(__dirname, '..', '.demo-mongo-uri');

async function main(): Promise<void> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });

  const uri = replSet.getUri('eventide');
  writeFileSync(marker, uri, 'utf8');
  // eslint-disable-next-line no-console
  console.log(`[demo-mongo] replica set ready at ${uri}`);
  // eslint-disable-next-line no-console
  console.log(`[demo-mongo] URI written to ${marker}`);

  let stopping = false;
  const stop = async (): Promise<void> => {
    if (stopping) return;
    stopping = true;
    try {
      unlinkSync(marker);
    } catch {
      // Marker already gone.
    }
    await replSet.stop().catch(() => undefined);
    // eslint-disable-next-line no-console
    console.log('[demo-mongo] stopped');
    process.exit(0);
  };

  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

void main().catch((error: unknown) => {
  // eslint-disable-next-line no-console
  console.error('[demo-mongo] failed to start', error);
  process.exit(1);
});
