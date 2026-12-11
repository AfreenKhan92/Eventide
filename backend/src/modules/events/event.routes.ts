import { Router } from 'express';
import { createRequireAuth } from '../../middleware/auth';
import { requireAdmin } from '../../middleware/requireAdmin';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import type { UserRepository } from '../auth/user.repository';
import type { EventController } from './event.controller';
import {
  addSeatsSchema,
  createEventSchema,
  idParamSchema,
  searchQuerySchema,
  updateEventSchema,
} from './event.schemas';
import { bookSchema } from '../bookings/booking.schemas';

export function createEventRouter(controller: EventController, users: UserRepository): Router {
  const router = Router();
  const requireAuth = createRequireAuth(users);

  // The brief labels the entire Events group "(Protected)", so reads require a
  // session too. Only the mutating endpoints are further restricted to admins.
  router.use(requireAuth);

  router.get('/', controller.list);
  router.get('/search', validateQuery(searchQuerySchema), controller.search);
  router.get('/admin/stats', requireAdmin, controller.adminStats);

  router.post('/', requireAdmin, validateBody(createEventSchema), controller.create);
  router.put(
    '/:id',
    requireAdmin,
    validateParams(idParamSchema),
    validateBody(updateEventSchema),
    controller.update,
  );
  router.delete('/:id', requireAdmin, validateParams(idParamSchema), controller.remove);
  router.post(
    '/:id/add-seats',
    requireAdmin,
    validateParams(idParamSchema),
    validateBody(addSeatsSchema),
    controller.addSeats,
  );
  router.post(
    '/:id/book',
    validateParams(idParamSchema),
    validateBody(bookSchema),
    controller.book,
  );

  return router;
}
