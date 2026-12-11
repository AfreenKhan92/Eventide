/** Event codes are compared case-insensitively, so they are stored uppercase. */
export function normalizeEventCode(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeCategory(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}
