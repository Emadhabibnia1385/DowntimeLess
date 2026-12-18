'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '../primitives';
import { formatNumber, t } from '../strings';

/** A list that grows instead of paging (TanStack's `useInfiniteQuery`). */
export type PageMore = {
  hasMore: boolean;
  onLoadMore: () => void;
  isLoadingMore?: boolean;
};

// The row a keyboard lands on: a table row (React Aria makes it the focused one), or a card's first
// control, or the card itself.
function rowAt(list: Element, index: number): HTMLElement | null {
  const row =
    list.querySelectorAll<HTMLElement>('tbody [role="row"]')[index] ??
    list.querySelectorAll<HTMLElement>('[data-testid="data-cards"] > li')[
      index
    ];
  if (!row || row.getAttribute('role') === 'row') return row ?? null;
  const control = row.querySelector<HTMLElement>('button, a[href], input');
  if (control) return control;
  // A card with no control of its own still takes the focus, and is read from its start.
  row.tabIndex = -1;
  return row;
}

// A visible button, not a sentinel that loads on scroll: a keyboard and a screen reader reach it.
// It stays focused while it is pending; the rows that came are said once; when nothing is left the
// focus moves to the first of them instead of falling to the page.
export function LoadMore({
  hasMore,
  onLoadMore,
  isLoadingMore = false,
  rowCount,
  className,
}: PageMore & { rowCount: number; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const [asked, setAsked] = useState<number>();
  const [said, setSaid] = useState('');
  const [landing, setLanding] = useState<number>();
  if (asked !== undefined && rowCount > asked) {
    setSaid(t.pager.loadedMore(formatNumber(rowCount - asked)));
    setLanding(asked);
    setAsked(undefined);
  }
  useEffect(() => {
    const list = root.current?.closest('[data-slot="data-list"]');
    if (hasMore || landing === undefined || !focused.current || !list) return;
    focused.current = false;
    // React Aria draws a table's new rows a moment after the commit that brought them.
    const frame = requestAnimationFrame(() => rowAt(list, landing)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [hasMore, landing]);
  return (
    <div
      ref={root}
      className={['flex justify-center', className].filter(Boolean).join(' ')}
    >
      <span role="status" className="sr-only">
        {said}
      </span>
      {hasMore ? (
        <Button
          variant="secondary"
          className="pointer-coarse:h-11"
          isPending={isLoadingMore}
          onFocus={() => {
            focused.current = true;
          }}
          onBlur={(event) => {
            // A blur because the button went away (nothing left to load) is not the person leaving.
            const button = event.target;
            requestAnimationFrame(() => {
              if (button.isConnected) focused.current = false;
            });
          }}
          onPress={() => {
            setAsked(rowCount);
            setSaid('');
            onLoadMore();
          }}
        >
          {t.pager.loadMore}
        </Button>
      ) : null}
    </div>
  );
}
