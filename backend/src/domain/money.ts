/**
 * Money is stored as integer minor units (cents) so that arithmetic and
 * snapshots are exact. The API still speaks decimal numbers.
 */
export const MAX_PRICE_CENTS = 100_000_000; // 1,000,000.00
export const MAX_SEATS = 1_000_000;

export function decimalToCents(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError('Price must be a finite number.');
  }

  const cents = Math.round(value * 100);
  if (Math.abs(value * 100 - cents) > 1e-6) {
    throw new RangeError('Price cannot have more than two decimal places.');
  }
  if (cents < 0 || cents > MAX_PRICE_CENTS) {
    throw new RangeError(`Price must be between 0 and ${MAX_PRICE_CENTS / 100}.`);
  }

  return cents;
}

export function centsToDecimal(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function multiplyCents(unitPriceCents: number, tickets: number): number {
  const total = unitPriceCents * tickets;
  if (!Number.isSafeInteger(total)) {
    throw new RangeError('Booking total exceeds the supported range.');
  }
  return total;
}
