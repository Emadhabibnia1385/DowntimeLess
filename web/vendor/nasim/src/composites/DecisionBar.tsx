'use client';

import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { tv } from 'tailwind-variants';
import { Button } from '../primitives';
import { t } from '../strings';
import { ConfirmDialog } from './ConfirmDialog';
import { Kbd } from './Kbd';

const decisionBar = tv({
  slots: {
    // Sticky, not fixed: it stays at the bottom of whatever scrolls it (the page, a SidePanel's body)
    // while its owner is on screen, and never covers a sidebar. tokens.css sets its offset (clear of
    // the home indicator and a tab bar on the page) and its entry.
    root: 'nasim-decision-bar sticky z-30 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-overlay p-2 ps-4 text-foreground shadow-overlay',
    summary:
      'flex min-w-0 flex-1 items-center gap-2 text-sm text-pretty max-sm:basis-full max-sm:py-1',
    // On a phone the actions share the width, each a thumb's target; the main one is last, at the end.
    actions: 'flex items-center gap-2 max-sm:w-full max-sm:*:flex-1 sm:ms-auto',
    action: 'pointer-coarse:h-11',
  },
});

const BarContext = createContext<{
  busy: boolean;
  setBusy: (busy: boolean) => void;
}>({ busy: false, setBusy: () => {} });

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof (value as PromiseLike<unknown> | null)?.then === 'function';

// Where a key press is somebody's typing or another layer's, a shortcut must not fire.
// A type-to-select widget (a closed Select's trigger, a table, a tree) moves on a letter without
// stopping it, so the letter would also press an action.
const TYPING = [
  'input, textarea, select, [contenteditable=""], [contenteditable="true"]',
  '[role="menu"], [role="listbox"], button[aria-haspopup="listbox"]',
  '[role="grid"], [role="treegrid"], [role="tree"], [role="combobox"], [role="slider"], [role="spinbutton"]',
].join(', ');
const LAYER = '[role="dialog"], [role="alertdialog"]';

/** The props of `DecisionBar.Action`. */
export type DecisionBarActionProps = {
  /** The action's words («تأیید»). */
  label: string;
  /**
   * Runs the action, with the reason as written when `reason` asks for one. A promise holds the bar
   * busy (this action spinning, the others still) until it settles; report a failure on the screen.
   */
  onPress: (reason: string) => unknown;
  /** `"primary"` for the main action (one per bar, put it last), `"danger"` for a refusal. */
  tone?: 'primary' | 'secondary' | 'danger';
  /**
   * One Latin letter or digit that presses the action from the keyboard («a»), shown as a key cap on
   * a desktop. Matched by the key's place, so it works on a Persian layout too.
   */
  shortcut?: string;
  isDisabled?: boolean;
  /** The owner knows the action is running (a mutation's `isPending`). */
  isPending?: boolean;
  /** Ask first: the title of a ConfirmDialog that opens before the action runs. */
  confirmTitle?: string;
  /** The ConfirmDialog's words: what happens and whether it can be undone. */
  confirmDescription?: ReactNode;
  /** The ConfirmDialog asks for a reason, which `onPress` receives; needs `confirmTitle`. */
  reason?: 'optional' | 'required';
};

function DecisionBarAction({
  label,
  onPress,
  tone = 'secondary',
  shortcut,
  isDisabled,
  isPending,
  confirmTitle,
  confirmDescription,
  reason,
}: DecisionBarActionProps) {
  const bar = use(BarContext);
  const [running, setRunning] = useState(false);
  const [asking, setAsking] = useState(false);
  const pending = isPending ?? running;
  const disabled = Boolean(isDisabled) || (bar.busy && !pending);
  const slots = decisionBar();

  // The owner's own pending (a mutation that returns nothing) holds the bar like a returned promise.
  const { setBusy } = bar;
  useEffect(() => {
    if (!isPending) return;
    setBusy(true);
    return () => setBusy(false);
  }, [isPending, setBusy]);

  // Returns the promise so a ConfirmDialog stays open on a rejection.
  const run = (written: string) => {
    const result = onPress(written);
    if (!isThenable(result)) return result;
    setRunning(true);
    bar.setBusy(true);
    return Promise.resolve(result).finally(() => {
      setRunning(false);
      bar.setBusy(false);
    });
  };
  const press = () => {
    if (disabled || pending) return;
    if (confirmTitle) setAsking(true);
    // the screen reports its own failure; the bar only stops spinning
    else Promise.resolve(run('')).catch(() => {});
  };

  const latest = useRef(press);
  latest.current = press;
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!shortcut) return;
    const code = /^[a-z]$/i.test(shortcut)
      ? `Key${shortcut.toUpperCase()}`
      : /^\d$/.test(shortcut)
        ? `Digit${shortcut}`
        : null;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (code ? event.code !== code : event.key !== shortcut)
      )
        return;
      const target = event.target as Element | null;
      if (target?.closest?.(TYPING)) return;
      // An open layer takes the keys, unless it is the one the bar sits in (a SidePanel's body).
      const own = button.current?.closest(LAYER) ?? null;
      for (const layer of document.querySelectorAll(LAYER))
        if (layer !== own) return;
      event.preventDefault();
      latest.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shortcut]);

  return (
    <>
      <Button
        ref={button}
        size="md"
        variant={
          tone === 'primary'
            ? 'primary'
            : tone === 'danger'
              ? 'danger-soft'
              : 'secondary'
        }
        className={slots.action()}
        isDisabled={disabled}
        isPending={pending}
        aria-keyshortcuts={shortcut}
        onPress={press}
      >
        {label}
        {shortcut && !pending ? (
          <span aria-hidden className="pointer-coarse:hidden max-sm:hidden">
            {/* the cap takes the button's own colour: muted grey vanished on the primary fill */}
            <Kbd
              keys={[shortcut.toUpperCase()]}
              variant="light"
              className="text-current opacity-70"
            />
          </span>
        ) : null}
      </Button>
      {confirmTitle ? (
        <ConfirmDialog
          isOpen={asking}
          onOpenChange={setAsking}
          title={confirmTitle}
          description={confirmDescription}
          confirmLabel={label}
          tone={tone === 'danger' ? 'danger' : 'default'}
          reason={reason}
          onConfirm={(written) => run(written) as Promise<unknown> | void}
        />
      ) : null}
    </>
  );
}

type DecisionBarProps = {
  /** The actions, `DecisionBar.Action` or any buttons: the main one last. */
  children: ReactNode;
  /** What the decision is about, at the start: «۳ از ۱۲ رسید», «۲ تغییر ذخیره‌نشده», an error. */
  summary?: ReactNode;
  /** Names the bar for a screen reader; defaults to «کارهای این مورد». */
  label?: string;
  /** `false` takes the bar away (nothing to decide); it slides in when it comes back. Default `true`. */
  isOpen?: boolean;
  className?: string;
};

// The open bars of each scrolling box and their heights: the box keeps room for the tallest, and lets
// it go only when the last one closes.
const room = new WeakMap<HTMLElement, Map<HTMLElement, number>>();

function reserve(target: HTMLElement, bars: Map<HTMLElement, number>) {
  if (bars.size === 0) {
    target.style.removeProperty('scroll-padding-bottom');
    return;
  }
  target.style.scrollPaddingBottom = `${Math.max(...bars.values()) + 24}px`;
}

// The nearest ancestor that scrolls, or null for the page itself.
function scroller(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node === document.body || node === document.documentElement)
      return null;
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/**
 * A footer for a decision: it stays at the bottom of the screen, or of the box that scrolls it, while
 * what it decides is on screen, with the main action where a thumb reaches. Under a detail view, in a
 * SidePanel, under a form (FormPage's and the settings' save bar are built on it).
 */
export function DecisionBar({
  children,
  summary,
  label = t.decisionBar.label,
  isOpen = true,
  className,
}: DecisionBarProps) {
  // A count, not a flag: the bar stays busy until the last running action settles.
  const [running, setRunning] = useState(0);
  const [setBusy] = useState(
    () => (on: boolean) =>
      setRunning((count) => Math.max(0, count + (on ? 1 : -1))),
  );
  const element = useRef<HTMLDivElement>(null);
  // React removes the bar before its cleanup runs, so the cleanup cannot ask the bar where focus was.
  const hadFocus = useRef(false);
  const slots = decisionBar();

  // A focused field must not hide under the bar (WCAG 2.4.11): the box that scrolls it keeps that
  // much room at its bottom when it scrolls a field into view. In a box the bar sits on its edge.
  useLayoutEffect(() => {
    const bar = element.current;
    if (!isOpen || !bar) return;
    const box = scroller(bar);
    if (box) bar.dataset.inBox = '';
    const target = box ?? document.documentElement;
    let open = room.get(target);
    if (!open) room.set(target, (open = new Map()));
    const bars = open;
    const keep = () => {
      bars.set(bar, bar.offsetHeight);
      reserve(target, bars);
    };
    keep();
    const observer = new ResizeObserver(keep);
    observer.observe(bar);
    // The owner (FormPage, a settings section) marks itself: focus in a bar that leaves (a save that
    // went through) lands there instead of on the page's top.
    const owner = bar.closest<HTMLElement>('[data-bar-owner]');
    return () => {
      observer.disconnect();
      bars.delete(bar);
      reserve(target, bars);
      const focused = hadFocus.current;
      hadFocus.current = false;
      if (!owner || !focused) return;
      queueMicrotask(() => {
        const now = document.activeElement;
        if (!now || now === document.body || !now.isConnected)
          owner.focus({ preventScroll: true });
      });
    };
  }, [isOpen]);

  if (!isOpen) return null;
  return (
    <div
      ref={element}
      role="group"
      aria-label={label}
      data-slot="decision-bar"
      className={slots.root({ className })}
      onFocus={() => {
        hadFocus.current = true;
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          hadFocus.current = false;
      }}
    >
      {summary ? <div className={slots.summary()}>{summary}</div> : null}
      <div className={slots.actions()}>
        <BarContext value={{ busy: running > 0, setBusy }}>
          {children}
        </BarContext>
      </div>
    </div>
  );
}

DecisionBar.Action = DecisionBarAction;
