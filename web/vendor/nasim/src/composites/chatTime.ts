import { useSyncExternalStore } from 'react';
import { t } from '../strings';

const never = () => () => {};

/**
 * False on the server and while hydrating. A clock, «today» and the day a message falls on depend on
 * the device's zone and the moment, so the server draws none of them: its markup would not match.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}

/** A moment as an API sends it: a Date, an ISO string or epoch milliseconds. */
export type ChatTime = Date | string | number;

export const toDate = (value: ChatTime): Date =>
  value instanceof Date ? value : new Date(value);

const clock = new Intl.DateTimeFormat('fa-IR', {
  hour: '2-digit',
  minute: '2-digit',
});
const dayMonth = new Intl.DateTimeFormat('fa-IR', {
  day: 'numeric',
  month: 'long',
});
const withYear = new Intl.DateTimeFormat('fa-IR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const year = new Intl.DateTimeFormat('fa-IR', { year: 'numeric' });

// The device's own calendar day, so a message at 23:50 and one at 00:10 fall on two days.
export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** «۰۹:۰۵» */
export const formatClock = (date: Date) => clock.format(date);

/** «امروز», «دیروز», «۱۵ آذر», or «۱۵ آذر ۱۴۰۴» in another Persian year. */
export function formatDay(date: Date, now = new Date()): string {
  if (dayKey(date) === dayKey(now)) return t.conversation.today;
  const before = new Date(now);
  before.setDate(now.getDate() - 1);
  if (dayKey(date) === dayKey(before)) return t.conversation.yesterday;
  return year.format(date) === year.format(now)
    ? dayMonth.format(date)
    : withYear.format(date);
}

/** A list row's time: the clock today, the day before that. */
export const formatWhen = (date: Date, now = new Date()) =>
  dayKey(date) === dayKey(now) ? formatClock(date) : formatDay(date, now);
