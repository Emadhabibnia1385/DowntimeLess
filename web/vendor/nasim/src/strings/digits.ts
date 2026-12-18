import { formatNumber, persianDigits, t } from '.';

const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC = '٠١٢٣٤٥٦٧٨٩';

/** Persian («۰۹۱۲») and Arabic-Indic («٠٩١٢») digits as Latin ones («0912»); everything else as it is. */
export function toLatinDigits(text: string): string {
  return text.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN.indexOf(digit);
    return String(persian >= 0 ? persian : ARABIC.indexOf(digit));
  });
}

/** Latin digits as Persian ones, everything else as it is: «0078» is «۰۰۷۸», no grouping. */
export function toPersianDigits(text: string): string {
  return persianDigits(text);
}

// Past fifteen digits a number stops being exact; no amount in rial comes near it.
const MAX_DIGITS = 15;

/**
 * The whole number in a typed or pasted amount: Persian, Arabic or Latin digits, separators, a unit
 * word and a fraction («۱۲٬۳۴۵٫۰۰ تومان» is 12345) set aside, a leading minus kept. Undefined when it
 * holds no digit.
 */
export function parseAmount(text: string): number | undefined {
  const latin = toLatinDigits(text).replace(/[.٫].*$/, '');
  const digits = latin.replace(/\D/g, '').slice(0, MAX_DIGITS);
  if (!digits) return undefined;
  const value = Number(digits);
  // A minus may follow the direction marks Intl puts before it (U+2212 or a hyphen).
  return /^[\s\p{Cf}]*[-−]/u.test(latin) && value !== 0 ? -value : value;
}

/**
 * An Iranian mobile number in one form: `+989121234567` (`e164`) or `09121234567` (`local`), from
 * whatever was typed or pasted (+98, 0098, 98, a leading zero or none, Persian digits, spaces, dashes).
 * Undefined when it is not one. `PhoneField` reads its input with it, so a schema that calls it
 * accepts exactly what the field does. It lives here, not in the field's client module, so a server
 * action's schema can call it.
 */
export function normalizeMobile(
  text: string,
  format: 'e164' | 'local',
): string | undefined {
  const digits = toLatinDigits(text).replace(/[^\d+]/g, '');
  const national = digits.replace(/^(\+98|0098|98(?=9\d{9}$)|0(?=9))/, '');
  if (!/^9\d{9}$/.test(national)) return undefined;
  return format === 'e164' ? `+98${national}` : `0${national}`;
}

/** An amount as a page shows it: grouped Persian digits and the unit, «۱۲٬۰۰۰ تومان». */
export function formatAmount(value: number, unit: 'toman' | 'rial'): string {
  return `${formatNumber(value)} ${t.amount[unit]}`;
}

const UNITS = [
  ['byte', 1],
  ['kilobyte', 1024],
  ['megabyte', 1024 ** 2],
  ['gigabyte', 1024 ** 3],
] as const;

/** A file's size as a person reads it: «۳۴۰ کیلوبایت», «۱٫۲ مگابایت». */
export function formatFileSize(bytes: number): string {
  const [unit, size] =
    [...UNITS].reverse().find(([, size]) => bytes >= size) ?? UNITS[0];
  return new Intl.NumberFormat('fa-IR', {
    style: 'unit',
    unit,
    unitDisplay: 'long',
    maximumFractionDigits: unit === 'byte' ? 0 : 1,
  }).format(bytes / size);
}
