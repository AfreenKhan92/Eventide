import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { unauthorized } from '../errors/AppError';
import { verifyAccessToken } from '../modules/auth/token';
import type { UserRepository } from '../modules/auth/user.repository';

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const MAX_TOKEN_LENGTH = 4096;

function readBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header) {
    throw unauthorized('An Authorization: Bearer token is required.');
  }

  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    throw unauthorized('The Authorization header must use the Bearer scheme.');
  }

  if (parts[1].length > MAX_TOKEN_LENGTH) {
    throw unauthorized('The access token is malformed.');
  }

  return parts[1];
}

export function createRequireAuth(users: UserRepository): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    void (async () => {
      try {
        const token = readBearerToken(req);
        let payload: ReturnType<typeof verifyAccessToken>;
        try {
          payload = verifyAccessToken(token, req.app.get('jwtSecret') as string);
        } catch {
          // jsonwebtoken's error classes (expired, malformed, bad signature)
          // are authentication failures, never 500s.
          throw unauthorized('The access token is invalid or has expired.');
        }

        if (!OBJECT_ID.test(payload.sub)) {
          throw unauthorized('The access token subject is invalid.');
        }

        // The token is only proof of identity. Role is always read from the
        // database, so a forged or stale role claim cannot grant access.
        const user = await users.findById(payload.sub);
        if (!user) {
          throw unauthorized('The account for this token no longer exists.');
        }

        req.user = {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
        next();
      } catch (error) {
        res.setHeader('WWW-Authenticate', 'Bearer realm="eventide"');
        next(error);
      }
    })();
  };
}
