import express, { type Express, type Request, type Response } from 'express';
import { env } from './config/env';
import { isDatabaseConnected } from './db/connect';
import { runInTransaction, type TransactionRunner } from './db/transaction';
import { systemClock, type Clock } from './domain/clock';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFound';
import {
  createRateLimitMiddleware,
  emailRateLimitKey,
  FixedWindowRateLimiter,
} from './middleware/rateLimit';
import { requestContext } from './middleware/requestContext';
import { corsMiddleware, securityHeaders } from './middleware/security';
import { buildApiRouter } from './routes';
import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import {
  MongooseUserRepository,
  type UserRepository,
} from './modules/auth/user.repository';
import { BookingController } from './modules/bookings/booking.controller';
import {
  MongooseBookingRepository,
  type BookingRepository,
} from './modules/bookings/booking.repository';
import { BookingService } from './modules/bookings/booking.service';
import { EventController } from './modules/events/event.controller';
import {
  MongooseEventRepository,
  type EventRepository,
} from './modules/events/event.repository';
import { EventService } from './modules/events/event.service';

export interface CreateAppOptions {
  users?: UserRepository;
  events?: EventRepository;
  bookings?: BookingRepository;
  clock?: Clock;
  transaction?: TransactionRunner;
  jwtSecret?: string;
  jwtExpiresIn?: string;
  bcryptRounds?: number;
  authRateLimitMax?: number;
  authRateLimitWindowMs?: number;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const users = options.users ?? new MongooseUserRepository();
  const events = options.events ?? new MongooseEventRepository();
  const bookings = options.bookings ?? new MongooseBookingRepository();
  const clock = options.clock ?? systemClock;
  const transaction = options.transaction ?? runInTransaction;
  const jwtSecret = options.jwtSecret ?? env.JWT_SECRET;
  const jwtExpiresIn = options.jwtExpiresIn ?? env.JWT_EXPIRES_IN;
  const bcryptRounds = options.bcryptRounds ?? env.BCRYPT_ROUNDS;

  const authService = new AuthService(users, { jwtSecret, jwtExpiresIn, bcryptRounds });
  const eventService = new EventService(events, bookings, transaction, clock);
  const bookingService = new BookingService(bookings, events, transaction, clock);

  const authController = new AuthController(authService);
  const eventController = new EventController(eventService, bookingService);
  const bookingController = new BookingController(bookingService);

  const limiter = new FixedWindowRateLimiter(
    options.authRateLimitMax ?? env.AUTH_RATE_LIMIT_MAX,
    options.authRateLimitWindowMs ?? env.AUTH_RATE_LIMIT_WINDOW_MS,
  );
  const authRateLimit = createRateLimitMiddleware(limiter, emailRateLimitKey);

  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.set('json escape', true);
  app.set('jwtSecret', jwtSecret);

  app.use(requestContext);
  app.use(securityHeaders);
  app.use(corsMiddleware);
  app.use(express.json({ limit: '16kb', strict: true }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const connected = isDatabaseConnected();
    res.status(connected ? 200 : 503).json({
      status: connected ? 'ok' : 'degraded',
      database: connected ? 'up' : 'down',
      time: new Date().toISOString(),
    });
  });

  app.use(
    '/api',
    buildApiRouter({
      users,
      authController,
      eventController,
      bookingController,
      authRateLimit,
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  // The server bootstrap needs the same service instance that routes use.
  app.locals.authService = authService;

  return app;
}
