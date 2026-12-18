import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';
import { formatAmount } from '../strings/digits';
import { t } from '../strings';
import { KeyValueList } from './KeyValueList';
import { LtrText } from './LtrText';

const summary = tv({
  slots: {
    root: 'flex flex-col gap-3',
    // A discount reads at a glance: the soft success pair, never a status fill with text on it.
    discount:
      'rounded-full bg-success-soft px-2 py-0.5 font-semibold text-success-soft-foreground',
    code: 'ms-1.5 rounded-md bg-default px-1.5 py-0.5 text-xs font-medium',
    // The figure the person acts on, set apart on the accent's soft pair and a size above the lines.
    total:
      'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-2xl bg-accent-soft px-4 py-3 text-accent-soft-foreground',
    totalLabel: 'text-sm font-medium',
    totalValue: 'text-xl font-bold tabular-nums',
    note: 'text-sm text-muted text-pretty',
  },
});

export type SummaryLine = {
  label: ReactNode;
  /** In whole units of `unit`; a discount is given as a positive amount and drawn with a minus. */
  amount: number;
  /** Takes the amount off: drawn «−۲۰٬۰۰۰ تومان» on a soft success pill. */
  isDiscount?: boolean;
  /** A Latin code after the label (a discount code, a plan's id), kept left to right. */
  code?: string;
};

type SummaryProps = {
  /** What is bought and what is added or taken off, in order. */
  lines: readonly (SummaryLine | false | null | undefined)[];
  /** What is paid in the end. The screen's figure: the part never adds the lines up. */
  total: number;
  /** Defaults to «مبلغ قابل پرداخت»; after payment, «پرداخت شده». */
  totalLabel?: string;
  /** Defaults to toman. */
  unit?: 'toman' | 'rial';
  /** One line under the total: what is taken from the wallet, when it renews. */
  note?: ReactNode;
  className?: string;
};

// What is about to be paid, or was: lines of label and amount, discounts, and a total that stands out.
// The total is the server's figure, never the sum of the lines, so a rounding or a fee the screen does not
// show cannot make the two disagree on screen. Server-renderable.
export function Summary({
  lines,
  total,
  totalLabel = t.summary.total,
  unit = 'toman',
  note,
  className,
}: SummaryProps) {
  const slots = summary();
  return (
    <div className={slots.root({ className })}>
      <KeyValueList
        // A product's name can run long: it wraps beside its amount, which stays whole on one line.
        className="[&_dd]:shrink-0 [&_dt]:min-w-0 [&_dt]:flex-1"
        items={lines.map(
          (line) =>
            line && {
              label: line.code ? (
                <>
                  {line.label}
                  <LtrText mono className={slots.code()}>
                    {line.code}
                  </LtrText>
                </>
              ) : (
                line.label
              ),
              value: line.isDiscount ? (
                <span className={slots.discount()}>
                  {/* The minus where a right-to-left reader starts, away from the unit: Intl's own keeps it
                      on the figure's left, where beside «تومان» it read as a dash. */}
                  {`−${formatAmount(Math.abs(line.amount), unit)}`}
                </span>
              ) : (
                formatAmount(line.amount, unit)
              ),
              numeric: true,
            },
        )}
      />
      <p className={slots.total()}>
        <span className={slots.totalLabel()}>{totalLabel}</span>
        <span className={slots.totalValue()}>
          {total === 0 ? t.summary.free : formatAmount(total, unit)}
        </span>
      </p>
      {note ? <p className={slots.note()}>{note}</p> : null}
    </div>
  );
}
