'use client';

import { type FocusEvent, type RefObject, useEffect, useRef } from 'react';

const FOCUSABLE =
  '[role="grid"], button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

// A control of the list that removes itself (the retry of a failed refresh, the last row of a page,
// a «select all» line) would drop the focus on the page. While the focus was inside the frame and
// fell to nothing, it goes back into the list: the grid, which React Aria hands to its row, or the
// first control left. A person who pressed outside is left alone.
export function useFocusRescue(frame: RefObject<HTMLElement | null>) {
  const inside = useRef(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const root = frame.current;
      const active = document.activeElement;
      if (!inside.current || !root || (active && active !== document.body))
        return;
      root.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    });
    return () => cancelAnimationFrame(id);
  });
  return {
    onFocus: () => {
      inside.current = true;
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (next && event.currentTarget.contains(next)) return;
      if (next) {
        inside.current = false;
        return;
      }
      // Focus to nothing: the control went away (rescue it) or the person pressed the page.
      const left = event.target;
      requestAnimationFrame(() => {
        if (left.isConnected) inside.current = false;
      });
    },
  };
}
