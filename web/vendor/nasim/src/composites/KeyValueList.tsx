import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';

const keyValueList = tv({
  slots: {
    root: 'flex flex-col divide-y divide-separator',
    row: 'flex gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0',
    // Never squeezed by its value, never wider than the row: a label longer than the row wraps.
    label: 'max-w-full shrink-0 text-sm text-muted',
    value: 'min-w-0 break-words text-sm font-medium text-foreground',
  },
  variants: {
    layout: {
      // label at the start, value at the end: balances, dates, plan names. A long value wraps under its label.
      split: {
        row: 'flex-wrap items-baseline justify-between',
        value: 'text-end',
      },
      // label above value: long values such as links and addresses
      stacked: { row: 'flex-col' },
      // pairs in two columns from `sm` up, label above value: the details of one record
      grid: {
        root: 'grid gap-x-6 gap-y-3 divide-y-0 sm:grid-cols-2',
        row: 'min-w-0 flex-col gap-0.5 py-0',
        label: 'text-xs',
        value: 'font-normal',
      },
    },
    // The island's rule (tokens.css): Latin digits as typed, aligned by the row, broken only where it must.
    ltr: { true: { value: 'nasim-ltr font-mono' } },
    numeric: { true: { value: 'tabular-nums' } },
    // The row that sums up the ones above it: a heavier line, the figure a size up.
    total: {
      true: {
        row: 'border-t border-border',
        label: 'font-medium text-foreground',
        value: 'text-base font-semibold',
      },
    },
  },
  // A value with dir="ltr" reads text-start and text-end left to right, so each side names the page's
  // own direction too (from the list's): split at the row's end, stacked at the start.
  compoundVariants: [
    {
      layout: 'split',
      ltr: true,
      class: { value: 'text-start [dl:dir(ltr)_&]:text-end' },
    },
    {
      layout: 'stacked',
      ltr: true,
      class: { value: 'text-end [dl:dir(ltr)_&]:text-start' },
    },
  ],
  defaultVariants: { layout: 'split' },
});

type KeyValueItem = {
  /** Only needed when labels repeat and rows can reorder; rows are keyed by position otherwise. */
  id?: string;
  label: ReactNode;
  value: ReactNode;
  /** Technical values (IDs, addresses, links): left to right, monospace, never wrapped mid-word. */
  ltr?: boolean;
  /** Numbers that line up with other rows: balances, prices, countdowns. */
  numeric?: boolean;
  /** The row that sums up the others (a total, an amount due): set apart and a size up. */
  total?: boolean;
};

type KeyValueListProps = {
  /** `false`, `null` and `undefined` are skipped, so a row that exists only sometimes is `cond && { … }`. */
  items: readonly (KeyValueItem | false | null | undefined)[];
  layout?: 'split' | 'stacked' | 'grid';
  className?: string;
};

export function KeyValueList({ items, layout, className }: KeyValueListProps) {
  return (
    <dl className={keyValueList({ layout }).root({ className })}>
      {items.map((item, index) => {
        if (!item) return null;
        const { id, label, value, ltr, numeric, total } = item;
        const slots = keyValueList({ layout, ltr, numeric, total });
        return (
          <div key={id ?? index} className={slots.row()}>
            <dt className={slots.label()}>{label}</dt>
            <dd className={slots.value()} dir={ltr ? 'ltr' : undefined}>
              {value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
