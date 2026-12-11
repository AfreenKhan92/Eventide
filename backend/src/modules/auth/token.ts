import { createHash } from 'node:crypto';
import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import type { UserRole } from '../../domain/types';

export const JWT_ISSUER = 'eventide';
export const JWT_AUDIENCE = 'eventide-web';

export interface AccessTokenPayload extends JwtPayload {
  sub: string;
  role: UserRole;
}

export function signAccessToken(
  user: { id: string; role: UserRole },
  secret: string,
  expiresIn: string,
): string {
  return jwt.sign({ sub: user.id, role: user.role }, secret, {
    algorithm: 'HS256',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  const payload = jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (typeof payload === 'string' || typeof payload.sub !== 'string') {
    throw new Error('Token payload is missing a subject.');
  }

  return payload as AccessTokenPayload;
}

export function hashIdempotencyPayload(eventId: string, tickets: number): string {
  return createHash('sha256').update(`${eventId}:${tickets}`).digest('hex');
}
