'use client';

import { Avatar } from '@heroui/react';
import type { ReactNode } from 'react';
import { ListBox, ListBoxItem } from 'react-aria-components';
import { tv } from 'tailwind-variants';
import { Skeleton } from '../primitives';
import { formatNumber, t } from '../strings';
import { type ChatTime, formatWhen, toDate, useHydrated } from './chatTime';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';

/** One conversation in the list. */
export type ConversationListItem = {
  id: string;
  /** Who it is with: a customer's name. */
  title: string;
  /** What it is about: a ticket's subject, an order's number. */
  subject?: string;
  /** The last message, cut to a line. */
  excerpt?: string;
  /** When the last message came. */
  at?: ChatTime;
  /** Messages the person has not read: the row is bold and wears the count. */
  unread?: number;
  /** Where it stands: a `StatusChip size="sm"`. */
  status?: ReactNode;
  /** A photo (`Avatar`); without it, the title's first letter. */
  avatar?: ReactNode;
};

const list = tv({
  slots: {
    root: 'flex min-h-0 flex-1 flex-col',
    toolbar: 'border-b border-separator p-3',
    scroller: 'min-h-0 flex-1 overflow-y-auto overscroll-contain',
    box: 'flex flex-col gap-0.5 p-2 outline-none',
    row: 'relative flex cursor-pointer gap-3 rounded-2xl px-3 py-3 text-start outline-none transition-colors hover:bg-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-focus motion-reduce:transition-none data-[selected]:bg-accent-soft',
    avatar: 'size-10 shrink-0',
    text: 'flex min-w-0 flex-1 flex-col gap-0.5',
    line: 'flex min-w-0 items-center gap-2',
    // The texts are <bdi> islands: a Latin name reads left to right yet keeps the column's edge.
    title: 'min-w-0 flex-1 truncate text-sm text-foreground',
    time: 'shrink-0 text-xs text-muted',
    subject: 'min-w-0 truncate text-sm text-foreground',
    excerpt: 'min-w-0 flex-1 truncate text-sm text-muted',
    count:
      'grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-foreground',
    footer: 'border-t border-separator p-3',
  },
  variants: {
    isUnread: {
      true: { title: 'font-bold', excerpt: 'text-foreground' },
      false: { title: 'font-medium' },
    },
  },
});

type ConversationListProps = {
  /** Names the list for a screen reader: «تیکت‌ها». */
  label: string;
  /** Undefined while the first page loads. */
  items?: readonly ConversationListItem[];
  /** The conversation on screen: marked, and announced as chosen. */
  selectedId?: string;
  /** A press, or Enter and Space on the focused row. */
  onSelect: (id: string) => void;
  /** Above the rows, fixed while they scroll: a `ListToolbar` with the search and the status tabs. */
  toolbar?: ReactNode;
  /** Under the rows: a `LoadMore`, a `Pager`. */
  footer?: ReactNode;
  /** The list could not be loaded: an error with `onRetry` in place of the rows. */
  isError?: boolean;
  onRetry?: () => void;
  /**
   * A search or a filter hides every row: «موردی پیدا نشد» with this as its button. Pass the list
   * state's `tableProps.onClearFilters`, which is set exactly while the list is narrowed.
   */
  onClearFilters?: () => void;
  /** With no conversations at all. @default «گفتگویی نیست» */
  emptyTitle?: string;
  emptyDescription?: string;
};

function LoadingRows() {
  return (
    <div aria-hidden className="flex flex-col gap-1 p-2">
      {[0, 1, 2, 3, 4].map((key) => (
        <div key={key} className="flex gap-3 px-3 py-3">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <Skeleton className="h-3.5 w-1/2 rounded-md" />
            <Skeleton className="h-3 w-4/5 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Initial({ title }: { title: string }) {
  return (
    <Avatar size="md" aria-hidden className="size-10 shrink-0">
      <Avatar.Fallback className="bg-accent-soft font-semibold text-accent-soft-foreground">
        {title.trim().charAt(0)}
      </Avatar.Fallback>
    </Avatar>
  );
}

/**
 * The conversations of an inbox: who, what about, the last message, when, how many unread and where it
 * stands, one of them chosen. Arrow keys move the focus; a press, Enter or Space opens the conversation.
 */
export function ConversationList({
  label,
  items,
  selectedId,
  onSelect,
  toolbar,
  footer,
  isError = false,
  onRetry,
  onClearFilters,
  emptyTitle = t.conversation.listEmpty,
  emptyDescription = t.conversation.listEmptyHint,
}: ConversationListProps) {
  const slots = list();
  const now = new Date();
  const hydrated = useHydrated();
  let body: ReactNode;
  if (isError && !items?.length) body = <ErrorState onRetry={onRetry} />;
  else if (items === undefined) body = <LoadingRows />;
  else if (items.length === 0)
    body = onClearFilters ? (
      <EmptyState
        title={t.state.noResultsTitle}
        description={t.state.noResults}
        action={{ label: t.state.clearFilters, onPress: onClearFilters }}
      />
    ) : (
      <EmptyState title={emptyTitle} description={emptyDescription} />
    );
  else
    body = (
      <ListBox
        aria-label={label}
        items={items}
        // The rows are cached by item: the times appear once hydrated only if the rows are told.
        dependencies={[hydrated]}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={selectedId ? [selectedId] : []}
        // Choosing opens a conversation and marks it read, so the focus alone never chooses: arrows and
        // Tab only move, a press or Enter and Space choose (APG: no selection on focus with side effects).
        selectionBehavior="toggle"
        onSelectionChange={(keys) => {
          if (keys === 'all') return;
          const [key] = keys;
          if (key !== undefined) onSelect(String(key));
        }}
        className={slots.box()}
      >
        {(item) => {
          const own = list({ isUnread: Boolean(item.unread) });
          return (
            <ListBoxItem
              id={item.id}
              textValue={item.title}
              className={slots.row()}
            >
              {item.avatar ?? <Initial title={item.title} />}
              <span className={slots.text()}>
                <span className={slots.line()}>
                  <span className={own.title()}>
                    <bdi>{item.title}</bdi>
                  </span>
                  {item.at && hydrated ? (
                    <span dir="auto" className={slots.time()}>
                      {formatWhen(toDate(item.at), now)}
                    </span>
                  ) : null}
                </span>
                {item.subject ? (
                  <span className={slots.subject()}>
                    <bdi>{item.subject}</bdi>
                  </span>
                ) : null}
                {/* The subject keeps the whole width; the status rides with the excerpt, which may be cut. */}
                {item.excerpt || item.unread || item.status ? (
                  <span className={slots.line()}>
                    <span className={own.excerpt()}>
                      <bdi>{item.excerpt}</bdi>
                    </span>
                    {item.status}
                    {item.unread ? (
                      <span className={slots.count()}>
                        <span aria-hidden>{formatNumber(item.unread)}</span>
                        <span className="sr-only">
                          {t.conversation.unread(formatNumber(item.unread))}
                        </span>
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </span>
            </ListBoxItem>
          );
        }}
      </ListBox>
    );
  return (
    <div className={slots.root()}>
      {toolbar ? <div className={slots.toolbar()}>{toolbar}</div> : null}
      <div className={slots.scroller()}>{body}</div>
      {footer ? <div className={slots.footer()}>{footer}</div> : null}
    </div>
  );
}
