'use client';

import { Header, Label, Separator } from '@heroui/react';
import { useEffect, useId, useState } from 'react';
import { tv } from 'tailwind-variants';
import { CheckIcon, ChevronDownIcon, RefreshIcon } from '../icons';
import { Button, Dropdown, Spinner } from '../primitives';
import { formatAgo, formatNumber, t } from '../strings';
import { useToolbar } from './toolbarContext';
import { useRefreshTimer } from './useRefreshTimer';

export type RefreshProps = {
  /** Fetch the list again. Return the promise (TanStack's `refetch()`) and the part knows when it ends. */
  onRefresh: () => void | Promise<unknown>;
  /** A request for the list is in flight, whoever started it: nothing fires over it. */
  isRefreshing?: boolean;
  /** When the rows shown arrived (ms, TanStack's `dataUpdatedAt`): said beside the button, and the count restarts. */
  updatedAt?: number;
  /**
   * Seconds between automatic refreshes, 0 for off: with it the part offers a menu of off, 15, 30 and 60
   * seconds and a pause, and owns the timer. With `onIntervalChange` the screen holds the choice.
   */
  interval?: number;
  onIntervalChange?: (seconds: number) => void;
  /** Defaults to «به‌روزرسانی». */
  label?: string;
};

const INTERVALS = [0, 15, 30, 60];
const PAUSE = '__pause';

const refresh = tv({
  slots: {
    // One control: the button and its menu share an edge, a hairline of the page between them.
    pair: 'inline-flex items-center gap-px',
    // The icon box is fixed, so a spinner or a tick never moves the words. Square on a phone.
    button:
      'pointer-coarse:h-11 @max-[40rem]:w-9 @max-[40rem]:min-w-9 @max-[40rem]:px-0 @max-[40rem]:pointer-coarse:w-11',
    icon: 'relative grid size-5 shrink-0 place-items-center [&>svg:not([data-slot=refresh-ring])]:size-4',
    ring: 'absolute inset-0 size-full -rotate-90',
    track: 'stroke-border',
    // Drains toward the next refresh; under reduced motion the dot on the menu button says it is on.
    progress:
      'stroke-accent transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:hidden',
    label: '@max-[40rem]:sr-only',
    // How fresh the rows are, in the button itself: beside it the words read as loose text around a
    // control (owner, 2026-12-07).
    ago: 'text-xs font-normal text-muted before:me-1.5 before:content-["·"] @max-[40rem]:hidden',
    menu: 'relative pointer-coarse:size-11',
    dot: 'absolute end-1.5 top-1.5 size-1.5 rounded-full bg-accent',
    updated: 'sr-only',
    // The whole sentence, for whoever opens the menu (a phone shows no time in the button).
    menuNote: 'px-3 pt-2 text-xs text-muted',
  },
  variants: {
    isPaused: { true: { progress: 'stroke-muted' } },
    isJoined: {
      true: { button: 'rounded-e-none', menu: 'rounded-s-none' },
    },
  },
});

const RADIUS = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function intervalLabel(seconds: number) {
  return seconds === 0
    ? t.toolbar.autoRefreshOff
    : t.toolbar.everySeconds(formatNumber(seconds));
}

// "When was this list last fetched", said again every half minute so the words never go stale.
function useClock(isOn: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isOn) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [isOn]);
  return now;
}

/**
 * The one refresh control of a list: a press refreshes now; with `interval` it also refreshes on its own,
 * from the moment data arrives, never over a request in flight, not while the tab is hidden or a menu or
 * dialog is open, and the person can pause it or turn it off.
 */
export function Refresh({
  onRefresh,
  isRefreshing = false,
  updatedAt,
  interval,
  onIntervalChange,
  label = t.toolbar.refresh,
}: RefreshProps) {
  const { isDisabled } = useToolbar();
  const updatedId = useId();
  const [own, setOwn] = useState(interval ?? 0);
  // Without `onIntervalChange` the part keeps the person's choice, and a new `interval` replaces it.
  const [given, setGiven] = useState(interval);
  if (given !== interval) {
    setGiven(interval);
    setOwn(interval ?? 0);
  }
  const seconds = onIntervalChange ? (interval ?? 0) : own;
  const [pending, setPending] = useState(0);
  // A press waits for its result to be said: { at } is the data's time then, `seen` once it ran.
  const [ask, setAsk] = useState<{
    at: number | undefined;
    seen: boolean;
    failed: boolean;
  } | null>(null);
  const [said, setSaid] = useState('');
  // A press that brought new rows shows a tick for a moment: the eye gets the answer the ear gets.
  const [isDone, setDone] = useState(false);
  useEffect(() => {
    if (!isDone) return;
    const timer = setTimeout(() => setDone(false), 1600);
    return () => clearTimeout(timer);
  }, [isDone]);
  const busy = isRefreshing || pending > 0;
  const now = useClock(updatedAt !== undefined);

  const run = () => {
    const result = onRefresh();
    if (!(result instanceof Promise)) return;
    setPending((count) => count + 1);
    result
      .catch(() => setAsk((current) => current && { ...current, failed: true }))
      .finally(() => setPending((count) => count - 1));
  };

  const timer = useRefreshTimer({
    seconds,
    isRefreshing: busy,
    isHeld: isDisabled,
    restartKey: updatedAt,
    // a press whose request was never seen is over: this refresh is not its answer
    onFire: () => {
      setAsk(null);
      run();
    },
  });

  // A press is followed aloud: "working" once its request starts, then the outcome once it ends. A
  // refresh on its own stays quiet. The outcome is decided when the busy period ends: new data
  // (`updatedAt` moved) or a request with nothing to show for it (TanStack's refetch resolves on errors).
  useEffect(() => {
    if (!ask) return;
    if (busy) {
      if (!ask.seen) {
        setAsk({ ...ask, seen: true });
        setSaid(t.toolbar.refreshing);
      }
      return;
    }
    const arrived = updatedAt !== undefined && updatedAt !== ask.at;
    // not started yet (a fetch that sets isFetching a tick later): wait for it
    if (!ask.seen && !arrived && !ask.failed) return;
    const isFailed = ask.failed || (updatedAt === undefined ? false : !arrived);
    setSaid(isFailed ? t.toolbar.refreshFailed : t.toolbar.refreshed);
    setDone(!isFailed);
    setAsk(null);
  }, [ask, busy, updatedAt]);
  const isTimed = interval !== undefined;
  const choose = (next: number) => {
    if (onIntervalChange) onIntervalChange(next);
    else setOwn(next);
  };
  const choices = [...new Set([...INTERVALS, seconds])].sort((a, b) => a - b);
  const slots = refresh({ isPaused: timer.isPaused, isJoined: isTimed });
  const updated =
    updatedAt === undefined
      ? null
      : t.toolbar.lastUpdated(formatAgo(now - updatedAt));
  const fraction =
    timer.left === null || seconds <= 0 ? null : timer.left / (seconds * 1000);

  return (
    <span data-slot="refresh" className={slots.pair()}>
      <Button
        variant="secondary"
        className={slots.button()}
        isDisabled={isDisabled}
        aria-describedby={updated ? updatedId : undefined}
        // a press is ignored while busy: say so, without taking the focus away as isDisabled would
        aria-disabled={busy || undefined}
        data-refreshing={busy || undefined}
        onPress={() => {
          // a second press over a running request would only queue the same answer
          if (busy) return;
          setSaid('');
          setDone(false);
          setAsk({ at: updatedAt, seen: false, failed: false });
          timer.restart();
          run();
        }}
      >
        <span aria-hidden className={slots.icon()}>
          {fraction !== null ? (
            <svg
              data-slot="refresh-ring"
              className={slots.ring()}
              viewBox="0 0 20 20"
            >
              <circle
                cx={10}
                cy={10}
                r={RADIUS}
                fill="none"
                strokeWidth={1.5}
                className={slots.track()}
              />
              <circle
                cx={10}
                cy={10}
                r={RADIUS}
                fill="none"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
                className={slots.progress()}
              />
            </svg>
          ) : null}
          {busy ? (
            <Spinner aria-hidden color="current" size="sm" />
          ) : isDone ? (
            <CheckIcon data-slot="refresh-done" />
          ) : (
            <RefreshIcon />
          )}
        </span>
        <span className={slots.label()}>{label}</span>
        {updatedAt === undefined ? null : (
          <span aria-hidden data-slot="refresh-ago" className={slots.ago()}>
            {formatAgo(now - updatedAt)}
          </span>
        )}
      </Button>
      {isTimed ? (
        <Dropdown>
          <Button
            isIconOnly
            variant="secondary"
            className={slots.menu()}
            aria-label={t.toolbar.autoRefreshNamed(
              intervalLabel(seconds),
              timer.isPaused,
            )}
            isDisabled={isDisabled}
          >
            <ChevronDownIcon />
            {seconds > 0 && !timer.isPaused ? (
              <span aria-hidden className={slots.dot()} />
            ) : null}
          </Button>
          <Dropdown.Popover placement="bottom end">
            {updated ? <p className={slots.menuNote()}>{updated}</p> : null}
            <Dropdown.Menu
              onAction={(key) => {
                if (key !== PAUSE) return;
                if (timer.isPaused) timer.resume();
                else timer.pause();
              }}
            >
              <Dropdown.Section
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={[String(seconds)]}
                onSelectionChange={(keys) => {
                  const [next] = keys === 'all' ? [] : [...keys];
                  if (next !== undefined) choose(Number(next));
                }}
              >
                <Header>{t.toolbar.autoRefresh}</Header>
                {choices.map((choice) => (
                  <Dropdown.Item
                    key={choice}
                    id={String(choice)}
                    textValue={intervalLabel(choice)}
                  >
                    <Dropdown.ItemIndicator type="dot" />
                    <Label>{intervalLabel(choice)}</Label>
                  </Dropdown.Item>
                ))}
              </Dropdown.Section>
              {seconds > 0 ? (
                <>
                  <Separator />
                  <Dropdown.Section>
                    <Dropdown.Item
                      id={PAUSE}
                      textValue={
                        timer.isPaused ? t.toolbar.resume : t.toolbar.pause
                      }
                    >
                      <Label>
                        {timer.isPaused ? t.toolbar.resume : t.toolbar.pause}
                      </Label>
                    </Dropdown.Item>
                  </Dropdown.Section>
                </>
              ) : null}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      ) : null}
      {updated ? (
        <time
          id={updatedId}
          dateTime={new Date(updatedAt!).toISOString()}
          className={slots.updated()}
        >
          {updated}
        </time>
      ) : null}
      <span role="status" className="sr-only">
        {said}
      </span>
    </span>
  );
}

export type AutoRefreshProps = {
  /** Seconds between refreshes; defaults to 15. */
  every?: number;
  onRefresh: () => void;
  isRefreshing?: boolean;
};

/** @deprecated `ListToolbar.Refresh` with `interval`; this name goes in the next minor version. */
export function AutoRefresh({
  every = 15,
  onRefresh,
  isRefreshing,
}: AutoRefreshProps) {
  return (
    <Refresh
      interval={every}
      onRefresh={onRefresh}
      isRefreshing={isRefreshing}
    />
  );
}
