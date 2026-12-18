'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

// How long a submit whose handler returned nothing holds the form: TanStack Query's `mutate` reports
// its pending state on a later task (it notifies with setTimeout), and a second Enter or a double tap
// lands in between. Once the caller's `isPending` is true, it holds the form instead.
const HANDOFF_MS = 1000;

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof (value as PromiseLike<unknown> | null)?.then === 'function';

/**
 * One press, one submission, whatever the handler returns: a promise holds the form until it settles,
 * the caller's `isPending` holds it while it is true, and a handler that returned nothing holds it until
 * that `isPending` arrives. With no promise and no `isPending` there is nothing to wait for.
 */
export function useSubmitGuard(isPending: boolean | undefined) {
  // Refs, not state: the second press can arrive before React renders the first one's state.
  const running = useRef(false);
  const heldUntil = useRef(0);
  const [handoff, setHandoff] = useState(false);
  if (handoff && isPending) setHandoff(false);
  useLayoutEffect(() => {
    if (isPending) heldUntil.current = 0;
  }, [isPending]);
  useEffect(() => {
    if (!handoff) return;
    const timer = setTimeout(() => setHandoff(false), HANDOFF_MS);
    return () => clearTimeout(timer);
  }, [handoff]);
  return {
    isPending: Boolean(isPending) || handoff,
    /** Whether this submit may run; it then holds the form. */
    start() {
      if (running.current || isPending || performance.now() < heldUntil.current)
        return false;
      running.current = true;
      return true;
    },
    /** The handler ran (`valid`) and returned `returned`, or validation stopped it. */
    finish(valid: boolean, returned: unknown) {
      running.current = false;
      // A handler that returned nothing and a caller that drives no `isPending`: it is done.
      if (!valid || isThenable(returned) || isPending === undefined) return;
      heldUntil.current = performance.now() + HANDOFF_MS;
      setHandoff(true);
    },
  };
}
