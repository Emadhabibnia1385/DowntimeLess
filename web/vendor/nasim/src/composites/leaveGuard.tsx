'use client';

import { type ReactNode, useEffect, useState } from 'react';
import {
  isPassing,
  justPassed,
  leaveQuestions,
  pass,
  staysOnPage,
} from '../providers/leave';
import { t } from '../strings';
import { ConfirmDialog } from './ConfirmDialog';

/**
 * While something typed is unsaved, leaving asks first: a reload or a close gets the browser's own
 * question, a link inside the app gets a ConfirmDialog (the one FormDialog asks with before it
 * discards), and so does a menu item's link, which reaches the router with no click. Returns the
 * dialog, to render anywhere.
 * ponytail: the browser's Back, the host's Back and a move the screen makes with its own router are not
 * stopped; the Navigation API can cancel them in Chromium only, add it when a product asks.
 */
// One pass for every guard on the screen (providers/leave.ts): the move one guard lets through must pass
// the others, or two unsaved forms hand the click back and forth for ever. The first guard to catch a
// move stops it, so only one question is asked.
export function useLeaveGuard(isDirty: boolean): ReactNode {
  // The move that waits for the answer.
  const [leave, setLeave] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (!isDirty) return;
    // The first move asked about stands: a menu link reaches the router on the press, and its click
    // comes after.
    const ask = (go: () => void) => setLeave((waiting) => waiting ?? go);
    leaveQuestions.add(ask);
    const onUnload = (event: BeforeUnloadEvent) => {
      // the person already said «leave» to this very move
      if (justPassed()) return;
      event.preventDefault();
    };
    // Capture on the document runs before React's root listener, so neither Next's Link nor React
    // Aria's router sees the click it would navigate on.
    const onClick = (event: MouseEvent) => {
      if (
        isPassing() ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const to = new URL(anchor.href, window.location.href);
      // another site unloads this one: the browser asks; a jump inside the page loses nothing
      if (to.origin !== window.location.origin || staysOnPage(to)) return;
      event.preventDefault();
      event.stopPropagation();
      // A link that left the page meanwhile (its menu closed under the question) is followed by address.
      ask(() =>
        anchor.isConnected ? anchor.click() : window.location.assign(to.href),
      );
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      leaveQuestions.delete(ask);
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [isDirty]);

  return (
    <ConfirmDialog
      isOpen={leave !== null}
      onOpenChange={(open) => {
        if (!open) setLeave(null);
      }}
      tone="danger"
      title={t.leave.title}
      description={t.leave.description}
      confirmLabel={t.leave.leave}
      cancelLabel={t.leave.stay}
      onConfirm={() => {
        const go = leave;
        setLeave(null);
        if (go) pass(go);
      }}
    />
  );
}
