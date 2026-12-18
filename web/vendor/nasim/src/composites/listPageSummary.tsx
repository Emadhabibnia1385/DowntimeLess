import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';

/** One figure of a list's summary line: its label over its value. */
export type ListPageFigure = {
  /** Only needed when labels repeat; figures are keyed by position otherwise. */
  id?: string;
  /** What is counted («موجودی کل»). */
  label: ReactNode;
  /** The figure, formatted, with its unit. */
  value: ReactNode;
};

// Neither StatCard (a box per figure, 70px tall even at sm) nor KeyValueList (a column of rows) is a
// quiet line under a toolbar: this is label over value with a hairline between, no boxes. Two to a row
// on a phone, one row from sm, where a long strip wraps instead of scrolling out of sight.
const summary = tv({
  slots: {
    root: 'grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-surface-secondary px-4 py-3 sm:flex sm:flex-wrap sm:gap-x-0',
    figure:
      'flex min-w-0 flex-col gap-0.5 sm:border-s sm:border-separator sm:px-5 sm:first:border-s-0 sm:first:ps-0',
    label: 'truncate text-xs text-muted',
    value:
      'text-base leading-snug font-semibold text-foreground tabular-nums sm:text-lg',
  },
});

const slots = summary();

export function ListPageSummary({
  figures,
}: {
  figures: readonly ListPageFigure[];
}) {
  return (
    <dl data-slot="list-summary" className={slots.root()}>
      {figures.map((figure, index) => (
        <div key={figure.id ?? index} className={slots.figure()}>
          <dt className={slots.label()}>{figure.label}</dt>
          <dd className={slots.value()}>{figure.value}</dd>
        </div>
      ))}
    </dl>
  );
}
