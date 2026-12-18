// A range filter (days, an amount) as ONE value of a list's filter, «from..to», either end empty when
// open: it lives in the same filters, the same address (`created=2026-01-01..2026-01-31`) and the same
// chips as an option list, so nothing about a list's state had to learn a second shape. Pure.

/** The two ends of a range filter; `''` is an open end. */
export type FilterRange = { from: string; to: string };

const SEPARATOR = '..';

/** The filter value for a range: `rangeValue('1000', '')` is «1000..». Both ends empty is no filter. */
export function rangeValue(from: string, to: string): string[] {
  return from || to ? [`${from}${SEPARATOR}${to}`] : [];
}

/** The ends of a range filter's value, or null when the value is not a range. */
export function readRange(value: string | undefined): FilterRange | null {
  if (value === undefined) return null;
  const at = value.indexOf(SEPARATOR);
  if (at < 0 || value.indexOf(SEPARATOR, at + 1) >= 0) return null;
  const from = value.slice(0, at);
  const to = value.slice(at + SEPARATOR.length);
  return from || to ? { from, to } : null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const two = (n: number) => String(n).padStart(2, '0');

/** Whether a range end is a real day, `YYYY-MM-DD`: an address may hold anything (`2026-13-45`). */
export function isDay(value: string): boolean {
  if (!DAY.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  // A day past the month's end rolls into the next one instead of failing.
  return date.getDate() === Number(value.slice(8));
}

// The day of a row's value on this device: a moment (`2026-01-31T21:30:00Z`) falls on the person's own
// day (1 February in Tehran), not on its UTC one; a bare day is already one.
function localDay(value: string): string {
  if (DAY.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/**
 * Whether a row's value falls in the range, both ends included. Days compare as `YYYY-MM-DD` (a row's
 * full ISO moment counts on the device's own day); anything else compares as a number.
 */
export function inRange(value: unknown, range: FilterRange): boolean {
  const bound = range.from || range.to;
  if (DAY.test(bound)) {
    // A row may hold the moment itself: a Date, or milliseconds since 1970.
    const moment =
      value instanceof Date || typeof value === 'number'
        ? new Date(value)
        : null;
    if (moment && Number.isNaN(moment.getTime())) return false;
    const text = moment ? moment.toISOString() : value;
    if (typeof text !== 'string') return false;
    const day = localDay(text);
    if (!day) return false;
    return (!range.from || day >= range.from) && (!range.to || day <= range.to);
  }
  const number = typeof value === 'number' ? value : Number(value);
  if (value === null || value === '' || !Number.isFinite(number)) return false;
  return (
    (!range.from || number >= Number(range.from)) &&
    (!range.to || number <= Number(range.to))
  );
}
