import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z, type ZodTypeAny } from 'zod';
import { AppError, type ErrorDetail } from '../errors/AppError';

function issuesToDetails(error: z.ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : undefined,
    message: issue.message,
  }));
}

function handle<T>(schema: ZodTypeAny, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Request validation failed.', issuesToDetails(parsed.error));
  }
  return parsed.data as T;
}

export function validateBody<T>(schema: ZodTypeAny): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.body = handle<T>(schema, req.body);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function validateQuery<T>(schema: ZodTypeAny): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      // Express's `qs` parser is disabled in app.ts, so every query value is a
      // string or an array of strings. Arrays intentionally fail validation.
      (req as Request & { validatedQuery?: T }).validatedQuery = handle<T>(schema, req.query);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function validateParams<T>(schema: ZodTypeAny): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.params = handle<T>(schema, req.params) as Request['params'];
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function getValidatedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery: T }).validatedQuery;
}
