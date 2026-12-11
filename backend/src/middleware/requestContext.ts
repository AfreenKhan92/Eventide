import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { logger } from '../utils/logger';

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,100}$/;

export const requestContext: RequestHandler = (req, res, next) => {
  const provided = req.header('x-request-id');
  const requestId = provided && SAFE_REQUEST_ID.test(provided) ? provided : randomUUID();
  const startedAt = performance.now();

  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    logger.info('request_completed', {
      requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(performance.now() - startedAt),
      userId: req.user?.id,
    });
  });

  next();
};
