import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';
import { logger } from '../utils/logger';

const isPayloadTooLarge = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'type' in error &&
  (error as { type?: unknown }).type === 'entity.too.large';

const isJsonSyntaxError = (error: unknown): boolean =>
  error instanceof SyntaxError && 'body' in (error as object);

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error as { code?: unknown }).code === 11000;

function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (isPayloadTooLarge(error)) {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
  }
  if (isJsonSyntaxError(error)) {
    return new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON.');
  }

  // Mongoose validation and cast errors are client errors, never 500s.
  if (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: string }).name === 'ValidationError'
  ) {
    return new AppError(400, 'VALIDATION_ERROR', 'The request could not be validated.');
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: string }).name === 'CastError'
  ) {
    return new AppError(400, 'INVALID_ID', 'The supplied id is not valid.');
  }
  if (isDuplicateKey(error)) {
    return new AppError(409, 'CONFLICT', 'That value is already in use.');
  }

  return new AppError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
}

export const errorHandler = (
  error: unknown,
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1],
  next: Parameters<RequestHandler>[2],
): void => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const normalized = normalizeError(error);
  const requestId = res.locals.requestId as string | undefined;

  if (normalized.statusCode >= 500) {
    logger.error('request_failed', {
      requestId,
      method: req.method,
      path: req.path,
      userId: req.user?.id,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
  }

  res.status(normalized.statusCode).json({
    message: normalized.message,
    code: normalized.code,
    ...(normalized.details ? { details: normalized.details } : {}),
    ...(requestId ? { requestId } : {}),
  });
};
