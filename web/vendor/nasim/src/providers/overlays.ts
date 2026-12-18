'use client';

import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
} from 'react';

// Open layers: dialogs, sheets, menus, selects. Registered so the host's Back button closes the top one.
// A layer nested in another's tree is deeper than it, whichever effect ran first: React runs a child's
// effects before its parent's, so order alone would put a child that opened with its parent under it.
// A step (a split view's detail over its list) answers Back like a layer but covers nothing: a refresh
// timer keeps running under it.
type Entry = { close: () => void; depth: number; isStep: boolean };

let stack: readonly Entry[] = [];
const listeners = new Set<() => void>();

function publish(next: readonly Entry[]) {
  stack = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Adds a layer; the returned function removes it. `depth` is how deep it is nested in other layers. */
export function registerOverlay(
  close: () => void,
  depth = 1,
  isStep = false,
): () => void {
  const entry: Entry = { close, depth, isStep };
  publish([...stack, entry]);
  return () => publish(stack.filter((item) => item !== entry));
}

function topmost(): Entry | undefined {
  let top: Entry | undefined;
  // the deepest wins; among equals, the one that opened last
  for (const entry of stack) if (!top || entry.depth >= top.depth) top = entry;
  return top;
}

/** Asks the topmost layer to close. Returns false when nothing was open. */
export function closeTopOverlay(): boolean {
  const top = topmost();
  if (!top) return false;
  top.close();
  return true;
}

const coveringCount = () => stack.filter((entry) => !entry.isStep).length;

/**
 * How many layers are open (Back has something to close), how many of them cover the page (steps left
 * out), and a way to close the top one.
 */
export function useOverlayStack(): {
  count: number;
  covering: number;
  closeTop: () => boolean;
} {
  const count = useSyncExternalStore(
    subscribe,
    () => stack.length,
    () => 0,
  );
  const covering = useSyncExternalStore(subscribe, coveringCount, () => 0);
  return { count, covering, closeTop: closeTopOverlay };
}

/** How deep the tree is nested in layers; a layer provides its own depth to what it renders. */
export const LayerDepth = createContext(0);

/**
 * Registers a layer while `isOpen` and returns its depth (one more than the layer it is rendered in).
 * Nasim's dialogs, sheets, menus and selects already do this; it is for a layer of your own.
 */
export function useRegisterOverlay(
  isOpen: boolean,
  close: () => void,
  /** A step of the page (a detail over its list), not a layer over it: `covering` leaves it out. */
  isStep = false,
): number {
  const depth = use(LayerDepth) + 1;
  const latest = useEffectEvent(close);
  useEffect(() => {
    if (isOpen) return registerOverlay(() => latest(), depth, isStep);
  }, [isOpen, depth, isStep]);
  return depth;
}

/** What may close a layer. Every Nasim layer answers from this one table. */
export type CloseRules = {
  /** The Escape key. */
  escape: boolean;
  /** The host's Back button (Telegram's, Android's), through `closeTop`. */
  back: boolean;
  /** A press outside it, on the backdrop, and a drag of a sheet. */
  outside: boolean;
  /** Its own close button. */
  button: boolean;
};

/**
 * How long a layer stays busy before its deliberate ways out (its close button, the host's Back) work
 * again. A request that never settles (a stalled connection in a web view) must not trap the person;
 * the request is not cancelled, the layer only closes.
 */
export const BUSY_ESCAPE_MS = 10_000;

/**
 * Busy closes by nothing: the request is still running and its result must be seen. After
 * `BUSY_ESCAPE_MS` (`isStalled`) the close button and Back work again; what happens by accident (the
 * backdrop, a drag, Escape) stays blocked while it is busy. Not dismissable (input that a stray press must
 * not throw away) keeps the backdrop, the drag and Escape out, and leaves the explicit ways: the close
 * button and Back, which is navigation the host owns.
 */
export function closeRules({
  isDismissable = true,
  isBusy = false,
  isStalled = false,
}: {
  isDismissable?: boolean;
  isBusy?: boolean;
  isStalled?: boolean;
}): CloseRules {
  if (isBusy)
    return {
      escape: false,
      back: isStalled,
      outside: false,
      button: isStalled,
    };
  return {
    escape: isDismissable,
    back: true,
    outside: isDismissable,
    button: true,
  };
}

/** True once `isBusy` has held for `BUSY_ESCAPE_MS`; false again as soon as it is not busy. */
export function useStalled(isBusy: boolean): boolean {
  const [stalled, setStalled] = useState(false);
  if (!isBusy && stalled) setStalled(false);
  useEffect(() => {
    if (!isBusy) return;
    const timer = setTimeout(() => setStalled(true), BUSY_ESCAPE_MS);
    return () => clearTimeout(timer);
  }, [isBusy]);
  return isBusy && stalled;
}

type LayerOptions = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  isDismissable?: boolean;
  isBusy?: boolean;
};

/**
 * The layer core: registers the layer and returns its rules, its depth, and the props for React Aria's
 * overlay (`isDismissable`, `isKeyboardDismissDisabled`, an `onOpenChange` that drops a close the rules
 * forbid, as a close button pressed while busy).
 */
export function useLayer({
  isOpen,
  onOpenChange,
  isDismissable,
  isBusy,
}: LayerOptions) {
  const isStalled = useStalled(Boolean(isBusy));
  const rules = closeRules({ isDismissable, isBusy, isStalled });
  const depth = useRegisterOverlay(isOpen, () => {
    if (rules.back) onOpenChange(false);
  });
  return {
    rules,
    depth,
    overlay: {
      isOpen,
      onOpenChange: (next: boolean) => {
        if (next || rules.button) onOpenChange(next);
      },
      isDismissable: rules.outside,
      isKeyboardDismissDisabled: !rules.escape,
    },
  };
}
