'use client';

import { useRef, useState } from 'react';
import { formatNumber, t } from '../strings';
import { Button, LinkButton } from '../primitives';
import { useFocusOffDisabled } from './useFocusOffDisabled';

type PagerProps = {
  /** The page shown, counting from 1. */
  page: number;
  /** How many pages there are, when the list knows (a cursor-paged list does not). */
  pageCount?: number;
  /** Without `pageCount`: whether another page follows. */
  hasNext?: boolean;
  /** Whether a page comes before; by default, any page after the first. */
  hasPrevious?: boolean;
  /** The next page is being fetched: «در حال به‌روزرسانی» joins the page number. */
  isFetching?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  /** A list rendered on the server: the buttons are links, and work without JavaScript. */
  previousHref?: string;
  nextHref?: string;
  className?: string;
};

const BUTTON = 'pointer-coarse:h-11';

// Previous and next with the page said in words (Persian digits). The visible words are not live: a hidden
// copy announces a page change once, not the first render or a refetch.
export function Pager({
  page,
  pageCount,
  hasNext,
  hasPrevious = page > 1,
  isFetching,
  onPrevious,
  onNext,
  previousHref,
  nextHref,
  className,
}: PagerProps) {
  const root = useRef<HTMLElement>(null);
  const [first] = useState(page);
  const [moved, setMoved] = useState(false);
  if (!moved && page !== first) setMoved(true);
  const last = pageCount !== undefined ? page >= pageCount : !hasNext;
  const pressed = useFocusOffDisabled(root, page, (nav) =>
    nav.querySelector<HTMLElement>('button:not([disabled]), a[href]'),
  );
  const where =
    pageCount !== undefined
      ? t.pager.pageOf(formatNumber(page), formatNumber(pageCount))
      : t.pager.page(formatNumber(page));
  const control = (
    kind: 'previous' | 'next',
    isDisabled: boolean,
    href: string | undefined,
    onPress: (() => void) | undefined,
  ) => {
    const label = t.pager[kind];
    return href && !isDisabled ? (
      <LinkButton variant="secondary" size="sm" className={BUTTON} href={href}>
        {label}
      </LinkButton>
    ) : (
      <Button
        variant="secondary"
        size="sm"
        className={BUTTON}
        isDisabled={isDisabled}
        onPress={() => {
          pressed();
          onPress?.();
        }}
      >
        {label}
      </Button>
    );
  };
  return (
    <nav
      ref={root}
      aria-label={t.pager.label}
      className={[
        'flex flex-wrap items-center justify-between gap-2',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="text-sm text-muted">
        {where}
        {isFetching ? ` · ${t.pager.refreshing}` : ''}
      </span>
      {/* Says a new page once: a refetch, which comes and goes, is the busy table's to say. */}
      <span className="sr-only" aria-live="polite">
        {moved ? where : ''}
      </span>
      <div className="flex gap-2">
        {control('previous', !hasPrevious, previousHref, onPrevious)}
        {control('next', last, nextHref, onNext)}
      </div>
    </nav>
  );
}
