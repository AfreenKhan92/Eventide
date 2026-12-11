import { Router, type RequestHandler } from 'express';
import type { UserRepository } from '../modules/auth/user.repository';
import type { AuthController } from '../modules/auth/auth.controller';
import type { BookingController } from '../modules/bookings/booking.controller';
import type { EventController } from '../modules/events/event.controller';
import { createAuthRouter } from '../modules/auth/auth.routes';
import { createBookingRouter } from '../modules/bookings/booking.routes';
import { createEventRouter } from '../modules/events/event.routes';

export interface ApiDependencies {
  users: UserRepository;
  authController: AuthController;
  eventController: EventController;
  bookingController: BookingController;
  authRateLimit: RequestHandler;
}

export function buildApiRouter(deps: ApiDependencies): Router {
  const router = Router();

  router.use('/auth', createAuthRouter(deps.authController, deps.users, deps.authRateLimit));
  router.use('/events', createEventRouter(deps.eventController, deps.users));
  router.use('/bookings', createBookingRouter(deps.bookingController, deps.users));

  return router;
}
