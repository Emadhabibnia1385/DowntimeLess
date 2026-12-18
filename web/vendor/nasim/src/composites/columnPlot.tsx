'use client';

import {
  Fragment,
  type KeyboardEvent,
  type PointerEvent,
  useId,
  useRef,
  useState,
} from 'react';
import { tv } from 'tailwind-variants';
import { t } from '../strings';
import type { ChartPoint, ChartTone } from './Charts';

const plot = tv({
  slots: {
    box: 'relative w-full rounded-md bg-surface-secondary outline-none touch-pan-y focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-(--focus)',
    svg: 'absolute inset-0 size-full',
    gutter: 'relative shrink-0 text-xs text-muted',
    labels: 'relative h-4 text-xs text-muted',
    tooltip:
      'pointer-events-none absolute bottom-full z-10 mb-2 w-max max-w-64 rounded-md border border-border bg-overlay px-2.5 py-1.5 text-xs text-foreground shadow-overlay',
  },
  variants: {
    size: {
      md: { box: 'h-36', gutter: 'h-36' },
      lg: { box: 'h-40', gutter: 'h-40' },
    },
  },
  defaultVariants: { size: 'md' },
});

// Written out, not built from the tone name: Tailwind only keeps class names it can read.
const BAR_FILL = {
  accent: 'fill-accent',
  success: 'fill-success',
  info: 'fill-info',
} as const satisfies Record<ChartTone, string>;

// Past this many columns the in-between labels would touch on a phone: only the two ends are written.
const ALL_LABELS = 14;
// The bar's share of its step, and the room left above the tallest one.
const BAR = 7;
const TOP = 96;

type ColumnPlotProps = {
  points: readonly ChartPoint[];
  summary: string;
  title: string;
  tone: ChartTone;
  size?: 'md' | 'lg';
  yTicks: readonly { value: number; label: string }[];
};

// The drawn part of ColumnChart: a bar per point, and the bar's figure on hover, a tap or the arrow keys,
// as AreaChart does; a figure in an SVG <title> alone never showed on a phone (audit D3).
export function ColumnPlot({
  points,
  summary,
  title,
  tone,
  size,
  yTicks,
}: ColumnPlotProps) {
  const hintId = useId();
  const gapId = useId();
  const [chosen, setChosen] = useState<number | null>(null);
  const [byKeys, setByKeys] = useState(false);
  const pressed = useRef(false);
  const slots = plot({ size });
  const last = points.length - 1;
  const active = chosen === null ? null : Math.min(chosen, last);
  const top = Math.max(
    0,
    ...yTicks.map((tick) => tick.value),
    ...points.map((point) => point.value ?? 0),
  );
  const width = Math.max(1, points.length) * 10;
  const step = 100 / Math.max(1, points.length);
  const centre = (index: number) => (index + 0.5) * step;
  const heightOf = (value: number) =>
    value > 0 ? Math.max(1.5, (value / top) * TOP) : 0;

  const choose = (index: number, keys: boolean) => {
    setChosen(Math.min(Math.max(index, 0), last));
    setByKeys(keys);
  };
  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0)
      choose(
        Math.floor(((event.clientX - box.left) / box.width) * points.length),
        false,
      );
  };
  const key = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') return setChosen(null);
    const from = active ?? last + 1;
    const next: Record<string, number | undefined> = {
      ArrowLeft: from - 1,
      ArrowRight: from + 1,
      Home: 0,
      End: last,
    };
    const to = next[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(to, true);
  };

  return (
    <div
      dir="ltr"
      className={`grid gap-x-2 gap-y-1 ${yTicks.length ? 'grid-cols-[auto_1fr]' : 'grid-cols-1'}`}
    >
      {yTicks.length ? (
        <div aria-hidden className={slots.gutter()}>
          {/* Sizes the gutter to the widest label; the visible ones sit on their lines. */}
          <div className="invisible h-0 overflow-hidden">
            {yTicks.map((tick) => (
              <div key={tick.value} className="whitespace-nowrap">
                {tick.label}
              </div>
            ))}
          </div>
          {yTicks.map((tick) => (
            <span
              key={tick.value}
              className="absolute end-0 -translate-y-1/2 whitespace-nowrap"
              style={{ top: `${100 - (tick.value / top) * TOP}%` }}
            >
              {tick.label}
            </span>
          ))}
        </div>
      ) : null}
      <div
        dir="ltr"
        role="group"
        aria-label={title}
        aria-describedby={hintId}
        tabIndex={0}
        className={slots.box()}
        onKeyDown={key}
        onFocus={() => {
          setChosen((current) => current ?? last);
          // A tap focuses the plot too: only a focus the keyboard brought is read aloud.
          setByKeys(!pressed.current);
          pressed.current = false;
        }}
        // A touch that became a scroll focuses nothing: it is no choice (no blur would ever clear it), and
        // it must not mute the next focus by keys.
        onPointerCancel={(event) => {
          pressed.current = false;
          if (document.activeElement !== event.currentTarget) setChosen(null);
        }}
        onBlur={() => {
          pressed.current = false;
          setChosen(null);
        }}
        onPointerMove={point}
        onPointerDown={(event) => {
          pressed.current = true;
          point(event);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setChosen(null);
        }}
      >
        {/* A missing figure is hatched in HTML: an SVG pattern stretched with the plot came out skewed. */}
        {points.map((one, index) =>
          one.value === null ? (
            <span
              key={one.key}
              aria-hidden
              data-part="gap"
              className="nasim-chart-gap absolute inset-y-0"
              style={{ left: `${index * step}%`, width: `${step}%` }}
            />
          ) : null,
        )}
        <svg
          role="img"
          aria-label={summary}
          viewBox={`0 0 ${width} 100`}
          preserveAspectRatio="none"
          className={slots.svg()}
        >
          {/* Empty on purpose: the gap's rect is only the hover target, its hatch is the HTML span above. */}
          {points.some((one) => one.value === null) ? (
            <defs>
              <pattern id={gapId} width={1} height={1} />
            </defs>
          ) : null}
          {yTicks
            .filter((tick) => tick.value > 0)
            .map((tick) => (
              <line
                key={tick.value}
                data-part="grid"
                x1={0}
                x2={width}
                y1={100 - (tick.value / top) * TOP}
                y2={100 - (tick.value / top) * TOP}
                className="stroke-border"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          <line
            x1="0"
            x2={width}
            y1="99.5"
            y2="99.5"
            className="stroke-field-border"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          {points.map((one, index) => {
            const x = index * 10 + (10 - BAR) / 2;
            const dim = active !== null && active !== index ? 0.45 : 1;
            if (one.value === null)
              return (
                <rect
                  key={one.key}
                  data-gap=""
                  x={x}
                  width={BAR}
                  y={0}
                  height={100}
                  fill={`url(#${gapId})`}
                >
                  <title>{one.tooltip}</title>
                </rect>
              );
            // A zero is a reading of nothing: a stub on the baseline, never the blank of a missing day.
            if (one.value <= 0)
              return (
                <Fragment key={one.key}>
                  <rect data-zero="" x={x} width={BAR} y={100} height={0}>
                    <title>{one.tooltip}</title>
                  </rect>
                  <line
                    x1={x}
                    x2={x + BAR}
                    y1={99}
                    y2={99}
                    className="stroke-muted"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                    opacity={dim * 0.6}
                  />
                </Fragment>
              );
            const height = heightOf(one.value);
            return (
              <rect
                key={one.key}
                x={x}
                width={BAR}
                y={100 - height}
                height={height}
                className={BAR_FILL[tone]}
                opacity={dim}
              >
                <title>{one.tooltip}</title>
              </rect>
            );
          })}
        </svg>
        {active !== null ? (
          <div
            aria-hidden
            dir="auto"
            data-slot="column-tooltip"
            className={slots.tooltip()}
            style={{
              left: `${centre(active)}%`,
              transform: `translateX(-${centre(active)}%)`,
            }}
          >
            {points[active]!.tooltip}
          </div>
        ) : null}
      </div>
      {yTicks.length ? <div /> : null}
      <div className={slots.labels()}>
        <div className="flex justify-between" aria-hidden="true">
          <span
            className="text-center"
            style={{ width: points.length > 1 ? `${step}%` : undefined }}
          >
            {points[0]?.label}
          </span>
          <span
            className="text-center"
            style={{ width: points.length > 1 ? `${step}%` : undefined }}
          >
            {points.length > 1 ? points[last]?.label : null}
          </span>
        </div>
        {points.length <= ALL_LABELS
          ? points.slice(1, -1).map((one, index) => (
              <span
                key={one.key}
                aria-hidden
                className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
                style={{ left: `${centre(index + 1)}%` }}
              >
                {one.label}
              </span>
            ))
          : null}
      </div>
      <p id={hintId} className="sr-only">
        {t.columnChart.hint}
      </p>
      <p className="sr-only" aria-live="polite">
        {byKeys && active !== null ? points[active]!.tooltip : ''}
      </p>
    </div>
  );
}
