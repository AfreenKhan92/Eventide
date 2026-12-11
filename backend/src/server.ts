import type { Server } from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './db/connect';
import type { AuthService } from './modules/auth/auth.service';
import { logger } from './utils/logger';

async function seedAdmin(): Promise<void> {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    logger.warn('admin_seed_skipped', {
      reason: 'ADMIN_EMAIL/ADMIN_PASSWORD are not both configured.',
    });
    return;
  }

  const app = createApp();
  const authService = app.locals.authService as AuthService;
  const outcome = await authService.ensureAdmin(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
  logger.info('admin_seed_complete', { email: env.ADMIN_EMAIL, outcome });
}

async function start(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);
  logger.info('database_connected');

  await seedAdmin();

  const app = createApp();
  const server: Server = app.listen(env.PORT, () => {
    logger.info('server_listening', { port: env.PORT, environment: env.NODE_ENV });
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('shutdown_started', { signal });

    server.close(() => {
      void disconnectDatabase()
        .then(() => {
          logger.info('shutdown_complete');
          process.exit(0);
        })
        .catch((error: unknown) => {
          logger.error('shutdown_failed', { error: String(error) });
          process.exit(1);
        });
    });

    setTimeout(() => {
      logger.error('shutdown_forced');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => {
  logger.error('unhandled_rejection', {
    error: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

void start().catch((error: unknown) => {
  logger.error('startup_failed', {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
});
