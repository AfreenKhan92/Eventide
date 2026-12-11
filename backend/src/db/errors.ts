export interface DuplicateKeyError {
  code: 11000;
  keyPattern?: Record<string, unknown>;
}

/**
 * MongoDB driver errors are detected structurally so the domain layer does not
 * depend on a particular driver class identity (or on hoisting details).
 */
export function asDuplicateKeyError(error: unknown): DuplicateKeyError | null {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11000
  ) {
    return error as unknown as DuplicateKeyError;
  }
  return null;
}
