'use client';

import { useSyncExternalStore } from 'react';
import { OfflineIcon } from '../chromeIcons';
import * as t from '../strings/base';
import { useLateText } from './useLateText';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** Whether the device has a connection; the server (and the first client render) say yes. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

type OfflineBannerProps = {
  /** Defaults to Nasim's own words. */
  children?: string;
};

// A polite strip above the page while the connection is down. Its live region is in the page all the
// time, empty while online: a region inserted with its message already in it is often not read.
export function OfflineBanner({
  children = t.state.offline,
}: OfflineBannerProps) {
  const online = useOnline();
  const message = useLateText(online ? '' : children);
  return (
    // aria-live holds the region from the start; the status role names it once it says something
    <div aria-live="polite" role={message ? 'status' : undefined}>
      {message ? (
        // A soft card inset from the page's edges, not a square strip with a hard rule (audit O15).
        <div className="mx-auto my-2 flex w-fit max-w-[calc(100%-2rem)] items-start gap-2 rounded-2xl border border-[color-mix(in_oklab,var(--warning)_40%,transparent)] bg-warning-soft px-4 py-2.5 text-sm text-foreground text-pretty">
          <span
            aria-hidden
            className="mt-0.5 shrink-0 text-warning-soft-foreground"
          >
            <OfflineIcon />
          </span>
          {message}
        </div>
      ) : null}
    </div>
  );
}
