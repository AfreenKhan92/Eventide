export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const ISO_WITH_ZONE_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

/** Strictly after now. An event starting exactly now is already started. */
export function isUpcoming(dateTime: Date, now: Date): boolean {
  return dateTime.getTime() > now.getTime();
}

export function isDateOnly(value: string): boolean {
  return DATE_ONLY_PATTERN.test(value);
}

export function parseDateTime(value: string): Date | null {
  if (!ISO_WITH_ZONE_PATTERN.test(value)) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Search bounds accept either a full ISO timestamp with an explicit zone or a
 * calendar date. Calendar dates are interpreted as UTC, with `to` covering the
 * whole day so users do not accidentally exclude events on the final date.
 */
export function parseRangeBoundary(value: string, edge: 'from' | 'to'): Date | null {
  if (isDateOnly(value)) {
    const suffix = edge === 'from' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';
    const parsed = new Date(`${value}${suffix}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return parseDateTime(value);
}
