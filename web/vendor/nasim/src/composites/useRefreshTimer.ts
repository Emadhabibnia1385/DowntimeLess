'use client';

import {
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
} from 'react';
import { useOverlayStack } from '../providers/overlays';

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

// React Aria marks every popover (a menu, a select, a filter panel) with data-trigger; rows must not
// move under a person who is choosing from one.
function isCovered() {
  return (
    document.querySelector(
      '[data-trigger], [role="dialog"], [role="alertdialog"]',
    ) !== null
  );
}

type RefreshTimer = {
  /** Milliseconds to the next refresh; null while automatic refresh is off. */
  left: number | null;
  isPaused: boolean;
  pause: () => void;
  resume: () => void;
  /** A refresh by hand: the next automatic one is a whole interval away. */
  restart: () => void;
};

/**
 * A deadline for the next automatic refresh. It starts again when `restartKey` changes (new data) or a
 * refresh ends, waits while `isHeld` (a request in flight, a disabled toolbar), a tab is hidden or an
 * overlay is open, and fires once as soon as it may when the deadline passed in the meantime.
 */
export function useRefreshTimer({
  seconds,
  isRefreshing,
  isHeld,
  restartKey,
  onFire,
}: {
  seconds: number;
  isRefreshing: boolean;
  isHeld: boolean;
  restartKey: unknown;
  onFire: () => void;
}): RefreshTimer {
  const every = seconds > 0 ? seconds * 1000 : 0;
  const [deadline, setDeadline] = useState<number | null>(null);
  // The time left when the person paused; the deadline means nothing until they resume.
  const [frozen, setFrozen] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const isHidden = useSyncExternalStore(
    subscribeVisibility,
    () => document.hidden,
    () => false,
  );
  const { covering: overlays } = useOverlayStack();
  const fire = useEffectEvent(onFire);
  const isStopped = isRefreshing || isHeld || isHidden || overlays > 0;

  // From the moment data arrives, not from the moment a request starts.
  useEffect(() => {
    if (isRefreshing) return;
    const at = Date.now();
    setNow(at);
    setDeadline(every ? at + every : null);
    setFrozen((left) => (left === null || !every ? null : every));
  }, [every, restartKey, isRefreshing]);

  useEffect(() => {
    if (deadline === null || frozen !== null || isStopped) return;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const at = Date.now();
      setNow(at);
      if (at < deadline) {
        timer = setTimeout(step, Math.min(1000, deadline - at));
      } else if (isCovered()) {
        timer = setTimeout(step, 1000);
      } else {
        setDeadline(at + every);
        fire();
      }
    };
    timer = setTimeout(
      step,
      Math.min(1000, Math.max(0, deadline - Date.now())),
    );
    return () => clearTimeout(timer);
  }, [deadline, frozen, isStopped, every]);

  return {
    left: frozen ?? (deadline === null ? null : Math.max(0, deadline - now)),
    isPaused: frozen !== null,
    pause: () => {
      if (deadline !== null) setFrozen(Math.max(0, deadline - Date.now()));
    },
    resume: () => {
      setDeadline(Date.now() + (frozen ?? every));
      setFrozen(null);
    },
    restart: () => {
      if (every && frozen === null) setDeadline(Date.now() + every);
      if (frozen !== null) setFrozen(every);
    },
  };
}
