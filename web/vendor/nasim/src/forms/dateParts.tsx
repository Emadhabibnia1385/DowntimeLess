'use client';

import { CloseIcon } from '../icons';
import { Button } from '../primitives';
import { t } from '../strings';

/**
 * The button that empties a date field: a small cross named by `label`, not a pill of words that took
 * half of a phone's box (audit F18). slot={null}: not the calendar trigger the picker offers its first
 * button.
 */
export function ClearDate({
  label,
  onClear,
}: {
  label?: string;
  onClear: () => void;
}) {
  return (
    <Button
      slot={null}
      isIconOnly
      variant="ghost"
      size="sm"
      aria-label={label ?? t.calendar.clear}
      onPress={onClear}
    >
      <CloseIcon className="size-4" />
    </Button>
  );
}

const YEAR = /^[0-9۰-۹]+$/;

/**
 * A calendar's heading drawn as Persian says it, the month first. Intl's fa-IR Persian calendar gives
 * «۱۴۰۵ آذر», which reads «year month» (audit F18). Only the drawing moves: the text, and so the name a
 * screen reader hears, stays Intl's.
 */
export function MonthFirst({ heading }: { heading: string }) {
  const [year, ...month] = heading.split(' ');
  if (!year || !month.length || !YEAR.test(year)) return heading;
  return (
    <span className="inline-flex gap-1">
      <span className="order-1">{year}</span> <span>{month.join(' ')}</span>
    </span>
  );
}
