import mongoose, { type ClientSession } from 'mongoose';

/**
 * Transaction boundary used by booking, cancellation, event update and delete.
 * Keeping this behind one function makes the consistency model explicit and
 * lets unit tests substitute a deterministic runner.
 */
export type TransactionRunner = <T>(work: (session: ClientSession) => Promise<T>) => Promise<T>;

export const runInTransaction: TransactionRunner = async (work) => {
  const session = await mongoose.startSession();
  let result: Awaited<ReturnType<typeof work>> | undefined;
  let completed = false;

  try {
    await session.withTransaction(
      async () => {
        result = await work(session);
        completed = true;
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
      },
    );

    if (!completed) {
      throw new Error('Transaction completed without producing a result.');
    }

    return result as Awaited<ReturnType<typeof work>>;
  } finally {
    await session.endSession();
  }
};
