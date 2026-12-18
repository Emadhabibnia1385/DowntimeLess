'use client';

import { useEffect, useRef, useState } from 'react';

// The older path: a hidden text area, selected and copied. It can take the focus away from the control
// that asked (and out of an open dialog), so the focus goes back where it was.
function copyBySelection(text: string): boolean {
  const before = document.activeElement as HTMLElement | null;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  try {
    area.select();
    // iOS selects nothing in a read-only text area without a range
    area.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
    if (before?.isConnected && document.activeElement !== before)
      before.focus({ preventScroll: true });
  }
}

/**
 * Copies `text` and says whether it was copied: the clipboard API first, then the older path that a web
 * view without the API's permission (Telegram's) still takes. Never throws.
 */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // refused: fall through to the older path
  }
  return copyBySelection(text);
}

export type CopyState = 'idle' | 'done' | 'failed';

// What a copy control shows: a success fades back after a moment, a failure stays until the next press.
export function useClipboardCopy(
  value: string,
  onCopy?: (isCopied: boolean) => void,
): {
  state: CopyState;
  copy: () => Promise<boolean>;
} {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    const done = await writeClipboard(value);
    setState(done ? 'done' : 'failed');
    if (timer.current) clearTimeout(timer.current);
    if (done) timer.current = setTimeout(() => setState('idle'), 2500);
    onCopy?.(done);
    return done;
  }

  return { state, copy };
}
