import { type ReactNode, useId } from 'react';
import { tv } from 'tailwind-variants';
import { TickIcon } from '../icons';

const statCard = tv({
  slots: {
    root: 'flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-surface p-4 shadow-surface sm:p-5',
    head: 'flex items-center justify-between gap-2',
    label: 'text-sm font-medium text-muted',
    icon: 'text-muted',
    // A pressable tile says it is one before it is pressed: an empty ring, ticked while its page is on screen.
    toggle:
      'grid size-4.5 shrink-0 place-items-center rounded-full border-2 border-field-border text-accent-foreground [&_svg]:size-3',
    value: 'text-2xl leading-tight font-bold text-foreground tabular-nums',
    // The trend sits at the end of the figure's line and drops under it when the figure is wide.
    figure: 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1',
    hint: 'text-xs leading-6 text-muted',
    sparkline: 'pt-1',
    // The press covers the card; a link in the footer stays above it.
    press:
      'absolute inset-0 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus)',
    // At the card's foot, so the footers of cards side by side line up.
    footer:
      'mt-auto [&_a]:relative [&_a]:z-10 [&_button]:relative [&_button]:z-10',
  },
  variants: {
    // A card that opens what it counts: a button over the card, tinted while it is the current one.
    isPressable: {
      true: {
        root: 'relative w-full cursor-pointer text-start transition-colors hover:border-accent motion-reduce:transition-none',
      },
    },
    isSelected: {
      true: {
        root: 'border-accent bg-accent-soft',
        toggle: 'border-accent bg-accent',
      },
    },
    size: {
      md: {},
      // A compact tile for a strip of figures: a third of the height, the figure still the loudest thing.
      sm: {
        root: 'gap-1 rounded-xl p-3 sm:p-3.5',
        label: 'text-xs',
        value: 'text-lg',
        press: 'rounded-xl',
        sparkline: 'pt-0',
      },
    },
  },
  defaultVariants: { size: 'md' },
});

type StatCardProps = {
  /** What is counted. */
  label: ReactNode;
  /** The figure: a formatted number or an amount with its unit. */
  value: ReactNode;
  /** Its scope or unit, in words. */
  hint?: ReactNode;
  /** Under the hint (a comparison with the last period); may hold paragraphs of its own. */
  footer?: ReactNode;
  /** Decorative, at the end of the label's line. */
  icon?: ReactNode;
  /** The change against the last period, at the end of the figure's line: a `TrendChip`. */
  trend?: ReactNode;
  /** The shape of the series, under the hint: a `Sparkline`. */
  sparkline?: ReactNode;
  /** The label's element: a heading when the tile titles a section of the page. */
  as?: 'p' | 'h2' | 'h3';
  /** The card becomes a toggle that narrows what is under it; above a list, the status filter is `ListToolbar.Tabs`. */
  onPress?: () => void;
  /** With `onPress`: its filter is on (`aria-pressed`). */
  isSelected?: boolean;
  /** `"sm"` is a compact tile, for a strip of five figures above a list. Default `"md"`. */
  size?: 'md' | 'sm';
  className?: string;
  'data-testid'?: string;
};

// A key figure: label, tabular value, its change and shape, and a line of context. Server-renderable.
export function StatCard({
  label,
  value,
  hint,
  footer,
  icon,
  trend,
  sparkline,
  as = 'p',
  onPress,
  isSelected = false,
  size,
  className,
  'data-testid': testId,
}: StatCardProps) {
  const pressable = onPress !== undefined;
  const labelId = useId();
  const valueId = useId();
  const slots = statCard({
    isPressable: pressable,
    isSelected: pressable && isSelected,
    size,
  });
  const Label = as;
  return (
    <div className={slots.root({ className })} data-testid={testId}>
      {pressable ? (
        // A button may hold phrasing content only: it lies over the card, named by its label and value.
        <button
          type="button"
          aria-pressed={isSelected}
          aria-labelledby={`${labelId} ${valueId}`}
          onClick={onPress}
          className={slots.press()}
        />
      ) : null}
      <div className={slots.head()}>
        <Label id={labelId} className={slots.label()}>
          {label}
        </Label>
        {icon ? (
          <span aria-hidden className={slots.icon()}>
            {icon}
          </span>
        ) : null}
        {pressable ? (
          <span aria-hidden data-slot="stat-toggle" className={slots.toggle()}>
            {isSelected ? <TickIcon /> : null}
          </span>
        ) : null}
      </div>
      {trend ? (
        <div className={slots.figure()}>
          <div id={valueId} className={slots.value()}>
            {value}
          </div>
          {trend}
        </div>
      ) : (
        <div id={valueId} className={slots.value()}>
          {value}
        </div>
      )}
      {hint ? <p className={slots.hint()}>{hint}</p> : null}
      {sparkline ? (
        <div data-slot="stat-sparkline" className={slots.sparkline()}>
          {sparkline}
        </div>
      ) : null}
      {footer ? <div className={slots.footer()}>{footer}</div> : null}
    </div>
  );
}
