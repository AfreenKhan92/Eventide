import { Router } from 'express';
import { createRequireAuth } from '../../middleware/auth';
import { validateParams } from '../../middleware/validate';
import type { UserRepository } from '../auth/user.repository';
import type { BookingController } from './booking.controller';
import { idParamSchema } from '../events/event.schemas';

export function createBookingRouter(controller: BookingController, users: UserRepository): Router {
  const router = Router();
  router.use(createRequireAuth(users));

  router.get('/me', controller.mine);
  router.post('/:id/cancel', validateParams(idParamSchema), controller.cancel);

  return router;
}
