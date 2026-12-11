import { Router, type RequestHandler } from 'express';
import type { AuthController } from './auth.controller';
import { loginSchema, registerSchema } from './auth.schemas';
import { createRequireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import type { UserRepository } from './user.repository';

export function createAuthRouter(
  controller: AuthController,
  users: UserRepository,
  authRateLimit: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/register',
    validateBody(registerSchema),
    authRateLimit,
    controller.register,
  );
  router.post('/login', validateBody(loginSchema), authRateLimit, controller.login);
  router.get('/me', createRequireAuth(users), controller.me);

  return router;
}
