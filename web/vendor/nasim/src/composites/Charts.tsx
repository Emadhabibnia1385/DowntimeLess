import { type ReactNode, useId } from 'react';
import { tv } from 'tailwind-variants';
import { t } from '../strings';
import {
  ChartLoading,
  type ChartTable,
  ChartTableDisclosure,
} from './chartTable';
import { ColumnPlot } from './columnPlot';

/*
 * Small accessible charts in plain SVG and HTML, no chart library. A bar's height is only a picture:
 * every exact value is text (the bar's tooltip, a sentence, a data table), so nothing is lost to scaling.
 * The plot sits in a left-to-right box so time runs left to right whatever the page direction, as in
 * AreaChart and Sparkline: a chart's time axis is a convention of its own, while a bar that fills
 * (UsageBar, Stepper) follows the reading direction.
 */

const column = tv({
  slots: {
    figure: 'flex flex-col gap-2',
    caption: 'text-sm font-semibold text-foreground',
    empty:
      'rounded-md border border-dashed border-field-border p-4 text-center text-sm text-muted',
  },
});

// The fill on its track (--default, as UsageBar's): charts.test.tsx holds each at 3:1 on it.
export const BAR_BACKGROUND = {
  accent: 'bg-accent',
  success: 'bg-success',
  info: 'bg-info',
} as const;

export type ChartTone = keyof typeof BAR_BACKGROUND;

export type ChartPoint = {
  key: string;
  /** Short label under the bar (a day of the month); past fourteen bars only the two ends are written. */
  label: string;
  /** The bar's tooltip, shown on hover, a tap and the arrow keys: its full label and exact value. */
  tooltip: string;
  /**
   * The height of the bar only; the exact value is in `tooltip` and in the table. A `null` is a missing
   * figure (no observation), never a zero: its step is hatched, and `tooltip` says so in words.
   */
  value: number | null;
};

type ColumnChartProps = {
  /** The chart's caption. */
  title: string;
  points: readonly ChartPoint[];
  /** What a screen reader hears for the picture: the range, how many have data, the peak. */
  summary: string;
  /** Shown instead of the picture when there is no value above zero: all zeros, all `null`, or none. */
  empty: string;
  /** Draws `summary` as a line under the title too. */
  showSummary?: boolean;
  tone?: ChartTone;
  size?: 'md' | 'lg';
  /** A line under the chart: how the heights are scaled. */
  note?: ReactNode;
  /** The exact values as a table behind a disclosure. */
  table?: ChartTable;
  /** Gridlines and their labels, in the app's units, as AreaChart's (`{ value: 20, label: '۲۰' }`). */
  yTicks?: readonly { value: number; label: string }[];
  /** The figures are on their way: a placeholder of the plot's height instead of the plot and the table. */
  isLoading?: boolean;
  /** Also on `${data-testid}-summary` and `${data-testid}-table`. */
  'data-testid'?: string;
};

// One bar per point. Server-renderable; the plot inside it is a small client part.
export function ColumnChart({
  title,
  points,
  summary,
  empty,
  showSummary = false,
  tone = 'accent',
  size,
  note,
  table,
  yTicks = [],
  isLoading = false,
  'data-testid': testId,
}: ColumnChartProps) {
  const captionId = useId();
  const slots = column();
  const max = Math.max(0, ...points.map((point) => point.value ?? 0));
  const drawn = points.length > 0 && max > 0;
  return (
    <figure
      className={slots.figure()}
      aria-labelledby={captionId}
      data-testid={testId}
    >
      <figcaption id={captionId} className={slots.caption()}>
        {title}
      </figcaption>
      {showSummary ? (
        <p
          className="text-sm text-muted"
          data-testid={testId ? `${testId}-summary` : undefined}
        >
          {summary}
        </p>
      ) : null}
      {isLoading ? (
        <ChartLoading size={size} label={t.common.loading} />
      ) : drawn ? (
        <ColumnPlot
          points={points}
          summary={summary}
          title={title}
          tone={tone}
          size={size}
          yTicks={yTicks}
        />
      ) : (
        <p className={slots.empty()}>{empty}</p>
      )}
      {note ? <p className="text-xs text-muted">{note}</p> : null}
      {table && points.length > 0 && !isLoading ? (
        <ChartTableDisclosure
          table={table}
          data-testid={testId ? `${testId}-table` : undefined}
        />
      ) : null}
    </figure>
  );
}

export type BarRow = {
  key: string;
  label: ReactNode;
  /** The length of the bar only; the exact values are the cells. */
  value: number;
  /** The exact values, one per `valueHeaders`, as text. */
  cells: readonly ReactNode[];
};

type BarTableProps = {
  /** The caption, and the table's name. */
  title: string;
  labelHeader: string;
  valueHeaders: readonly string[];
  rows: readonly BarRow[];
  /** Shown instead of the table when there are no rows. */
  empty: string;
  tone?: ChartTone;
  /** The caption is only for screen readers (the page has the heading already). */
  hideTitle?: boolean;
  /** Names the scrolling region; defaults to the title. */
  regionLabel?: string;
  /** The bars are decoration: hide them on a phone to give the numbers the width. */
  barFrom?: 'always' | 'sm';
  /**
   * Names the bars' column on screen («سهم از فروش»): what `value` measures, so a bar is never read as
   * the figure beside it. Without it the column is named for a screen reader only.
   */
  barHeader?: string;
  'data-testid'?: string;
};

// Horizontal bars that are themselves a data table: the label, a bar in proportion to `value`, and the exact
// values in text cells. Screen readers read a table. Server-renderable.
export function BarTable({
  title,
  labelHeader,
  valueHeaders,
  rows,
  empty,
  tone = 'accent',
  hideTitle = false,
  regionLabel,
  barFrom = 'always',
  barHeader,
  'data-testid': testId,
}: BarTableProps) {
  const captionId = useId();
  const max = Math.max(0, ...rows.map((row) => row.value));
  const barCell = barFrom === 'sm' ? 'hidden sm:table-cell' : '';
  return (
    <figure
      className="flex flex-col gap-2"
      aria-labelledby={captionId}
      data-testid={testId}
    >
      <figcaption
        id={captionId}
        className={hideTitle ? 'sr-only' : 'text-sm font-semibold'}
      >
        {title}
      </figcaption>
      {rows.length === 0 ? (
        <p className={column().empty()}>{empty}</p>
      ) : (
        // A named region that takes focus: a keyboard user can scroll a table wider than the screen.
        <div
          className="overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label={regionLabel ?? title}
        >
          <table className="w-full text-sm">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-border text-muted">
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {labelHeader}
                </th>
                <th
                  scope="col"
                  className={`w-1/4 px-2 py-2 text-start font-medium ${barCell}`}
                >
                  {barHeader ?? <span className="sr-only">{title}</span>}
                </th>
                {valueHeaders.map((header) => (
                  <th
                    key={header}
                    scope="col"
                    className="px-2 py-2 text-end font-medium"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className="border-b border-border last:border-0"
                >
                  <th
                    scope="row"
                    className="max-w-48 truncate px-2 py-2 text-start font-normal"
                  >
                    {row.label}
                  </th>
                  <td className={`px-2 py-2 ${barCell}`}>
                    <div
                      className="h-2.5 w-full rounded-full bg-default"
                      aria-hidden="true"
                    >
                      <div
                        className={`h-2.5 rounded-full ${BAR_BACKGROUND[tone]}`}
                        style={{
                          // a sliver keeps a small value visible; a zero draws nothing
                          width: `${max > 0 && row.value > 0 ? Math.max(2, (row.value / max) * 100) : 0}%`,
                        }}
                      />
                    </div>
                  </td>
                  {row.cells.map((cell, index) => (
                    <td
                      key={index}
                      className="whitespace-nowrap px-2 py-2 text-end"
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  );
}
