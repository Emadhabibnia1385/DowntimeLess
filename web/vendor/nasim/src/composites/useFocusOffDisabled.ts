'use client';

import { type RefObject, useEffect, useEffectEvent, useRef } from 'react';

// A pager button pressed onto the first or the last page turns disabled under the focus, which then
// rests on nothing a keyboard can use (or on the page itself). After such a press the focus moves to
// `pick`'s neighbour. Returns what the press calls.
export function useFocusOffDisabled(
  root: RefObject<HTMLElement | null>,
  page: number,
  pick: (root: HTMLElement) => HTMLElement | null,
): () => void {
  const pressed = useRef(false);
  const choose = useEffectEvent(pick);
  useEffect(() => {
    const frame = root.current;
    if (!pressed.current || !frame) return;
    pressed.current = false;
    const active = document.activeElement;
    const lost =
      !active ||
      active === document.body ||
      (frame.contains(active) && (active as HTMLButtonElement).disabled);
    if (lost) choose(frame)?.focus();
  }, [root, page]);
  return () => {
    pressed.current = true;
  };
}
