'use client';

import { type ReactNode, useId } from 'react';
import { tv } from 'tailwind-variants';
import { ArrowDownIcon, BackIcon, InfoIcon } from '../icons';
import { Button, LinkButton, Skeleton, Tooltip } from '../primitives';
import { useNativeBack } from '../providers/NasimContext';
import { formatNumber, t } from '../strings';
import {
  dayKey,
  formatClock,
  formatDay,
  toDate,
  useHydrated,
} from './chatTime';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import {
  Attachment,
  type ConversationAttachment,
  type ConversationMessage,
  MessageText,
  SendingMark,
} from './messageParts';
import { useSplitView } from './SplitView';
import { useMessageScroll } from './useMessageScroll';

export type { ConversationAttachment, ConversationMessage };

const conversation = tv({
  slots: {
    root: 'flex min-h-0 min-w-0 flex-1 flex-col',
    header:
      'flex min-h-16 items-center gap-2 border-b border-separator px-3 py-2.5 sm:gap-3 sm:px-4',
    heading: 'min-w-0 flex-1',
    title: 'truncate text-base font-semibold text-foreground',
    sub: 'mt-0.5 flex min-w-0 items-center gap-2 text-sm text-muted',
    actions: 'flex shrink-0 items-center gap-1',
    well: 'relative min-h-0 flex-1 bg-background',
    // Scroll anchoring is left on: it holds the view when a picture above loads. The prepend that it
    // cannot hold (at the very top, or Safari before 27) is measured in useMessageScroll.
    log: 'absolute inset-0 overflow-y-auto overscroll-contain px-3 sm:px-5',
    // The vertical padding is the list's, not the scroller's: a sticky day band then meets the pane's top edge.
    list: 'mx-auto flex min-h-full max-w-3xl flex-col justify-end py-4',
    composer: 'border-t border-separator bg-surface p-3',
    jump: 'absolute bottom-3 end-3 z-10 size-11 rounded-full bg-surface text-foreground shadow-overlay',
    count:
      'absolute -top-1.5 -start-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold text-accent-foreground',
  },
});

const message = tv({
  slots: {
    row: 'flex flex-col',
    name: 'px-3 pb-1 text-xs font-medium text-muted',
    bubble:
      'flex max-w-[min(36rem,85%)] flex-col gap-1.5 rounded-2xl px-3.5 py-2',
    meta: 'flex items-center justify-end gap-1 text-[0.6875rem] leading-4',
    failed: 'flex items-center gap-1 px-1 pt-1 text-xs text-danger',
  },
  variants: {
    author: {
      // Your own at the inline end, the other party's at the start: a side follows the reading direction.
      // The accent's own pair, as on a primary button: the person's words stand apart from the other
      // party's in both themes (a soft tint was lost beside a dark surface).
      me: {
        row: 'items-end',
        bubble: 'bg-accent text-accent-foreground',
      },
      them: {
        row: 'items-start',
        bubble: 'bg-surface text-foreground shadow-surface',
        meta: 'text-muted',
      },
      system: {},
    },
    isFirst: { true: { row: 'mt-3 first:mt-0' }, false: { row: 'mt-1' } },
    // A run of one author's messages reads as one block: the corners on their side meet.
    isJoinedAbove: { true: {} },
    isJoinedBelow: { true: {} },
    isFailed: {
      true: {
        bubble: 'ring-2 ring-danger ring-offset-2 ring-offset-background',
      },
    },
    isSending: { true: { bubble: 'opacity-70' } },
    isPhotoOnly: { true: { bubble: 'p-1' } },
  },
  compoundVariants: [
    { author: 'me', isJoinedAbove: true, class: { bubble: 'rounded-se-md' } },
    { author: 'me', isJoinedBelow: true, class: { bubble: 'rounded-ee-md' } },
    { author: 'them', isJoinedAbove: true, class: { bubble: 'rounded-ss-md' } },
    { author: 'them', isJoinedBelow: true, class: { bubble: 'rounded-es-md' } },
  ],
});

// Within this gap one author's messages are one run.
const RUN_GAP = 5 * 60_000;

type Row =
  | { kind: 'day'; key: string; label: string }
  | {
      kind: 'message';
      key: string;
      message: ConversationMessage;
      date: Date;
      above: boolean;
      below: boolean;
    };

const joins = (
  a: ConversationMessage | undefined,
  b: ConversationMessage | undefined,
) => {
  if (!a || !b || a.author === 'system' || a.author !== b.author) return false;
  if (a.name !== b.name) return false;
  const [from, to] = [toDate(a.at), toDate(b.at)];
  return (
    dayKey(from) === dayKey(to) &&
    Math.abs(to.getTime() - from.getTime()) <= RUN_GAP
  );
};

function rowsOf(messages: readonly ConversationMessage[], now: Date): Row[] {
  const rows: Row[] = [];
  let day = '';
  messages.forEach((item, index) => {
    const date = toDate(item.at);
    const key = dayKey(date);
    if (key !== day) {
      day = key;
      rows.push({
        kind: 'day',
        // By the message under it: one day can come twice when the messages are not in time order.
        key: `day-${item.id}`,
        label: formatDay(date, now),
      });
    }
    rows.push({
      kind: 'message',
      key: String(item.id),
      message: item,
      date,
      above: joins(messages[index - 1], item),
      below: joins(item, messages[index + 1]),
    });
  });
  return rows;
}

type ConversationProps = {
  /** Who the conversation is with, or its subject: the heading of the pane. */
  title: ReactNode;
  /** Under the title: a ticket's number, a category, the subject under a name. */
  description?: ReactNode;
  /** Where it stands, a `StatusChip size="sm"`, at the start of the line under the title. */
  status?: ReactNode;
  /** An `Avatar` before the title. */
  avatar?: ReactNode;
  /** Buttons at the end of the header: accept, close, a `RowActions` menu. */
  actions?: ReactNode;
  /** Oldest first. Undefined while the first page loads. */
  messages?: readonly ConversationMessage[];
  /** The messages could not be loaded: an error with `onRetry` in place of the log. */
  isError?: boolean;
  onRetry?: () => void;
  /** There are older messages to fetch: a button at the top, and they load as the person nears it. */
  hasOlder?: boolean;
  isLoadingOlder?: boolean;
  onLoadOlder?: () => void;
  /** A failed message's retry. */
  onRetryMessage?: (message: ConversationMessage) => void;
  /** A press on an attachment (an `ImageViewer` for a photo, a download for a file); else its `href`. */
  onOpenAttachment?: (
    attachment: ConversationAttachment,
    message: ConversationMessage,
  ) => void;
  /** At the bottom, always in view: a `MessageBar`, or its `closedNote` once nothing can be sent. */
  composer?: ReactNode;
  /** Names the message log. @default «پیام‌ها» */
  label?: string;
  /** With no messages yet. @default «هنوز پیامی نیست» */
  emptyTitle?: string;
  emptyDescription?: string;
  /** Read before your own messages when they carry no `name`. @default «شما» */
  meLabel?: string;
  /** Read before the other party's when they carry no `name`. @default «مخاطب» */
  themLabel?: string;
};

function Header({
  title,
  titleId,
  description,
  status,
  avatar,
  actions,
}: Pick<
  ConversationProps,
  'title' | 'description' | 'status' | 'avatar' | 'actions'
> & { titleId: string }) {
  const { back, showAside, asideLabel } = useSplitView();
  const nativeBack = useNativeBack();
  const slots = conversation();
  const backIcon = <BackIcon className="rtl:rotate-180" />;
  return (
    <header className={slots.header()}>
      {back && !nativeBack ? (
        'href' in back ? (
          <LinkButton
            href={back.href}
            isIconOnly
            variant="ghost"
            className="size-11 shrink-0"
            aria-label={t.split.back}
          >
            {backIcon}
          </LinkButton>
        ) : (
          <Button
            isIconOnly
            variant="ghost"
            className="size-11 shrink-0"
            aria-label={t.split.back}
            onPress={back.onPress}
          >
            {backIcon}
          </Button>
        )
      ) : null}
      {avatar}
      <div className={slots.heading()}>
        <h2 id={titleId} className={slots.title()}>
          <bdi>{title}</bdi>
        </h2>
        {status || description ? (
          <div className={slots.sub()}>
            {status}
            {description ? (
              <span className="min-w-0 truncate">{description}</span>
            ) : null}
          </div>
        ) : null}
      </div>
      {actions || showAside ? (
        <div className={slots.actions()}>
          {actions}
          {showAside ? (
            <Tooltip>
              <Button
                isIconOnly
                variant="ghost"
                className="size-11"
                aria-label={asideLabel}
                onPress={showAside}
              >
                <InfoIcon />
              </Button>
              <Tooltip.Content placement="bottom">{asideLabel}</Tooltip.Content>
            </Tooltip>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

function LoadingLog() {
  return (
    <div aria-hidden className="flex h-full flex-col justify-end gap-3 p-4">
      <Skeleton className="h-14 w-3/5 rounded-2xl" />
      <Skeleton className="ms-auto h-10 w-2/5 rounded-2xl" />
      <Skeleton className="h-20 w-2/3 rounded-2xl" />
      <Skeleton className="ms-auto h-12 w-1/2 rounded-2xl" />
    </div>
  );
}

/**
 * A conversation: who it is with, the messages both ways and the composer under them. The log scrolls
 * on its own, opens at the latest, follows new messages while the person is at the end and holds still
 * while they read older ones; the composer never moves.
 */
export function Conversation({
  title,
  description,
  status,
  avatar,
  actions,
  messages,
  isError = false,
  onRetry,
  hasOlder = false,
  isLoadingOlder = false,
  onLoadOlder,
  onRetryMessage,
  onOpenAttachment,
  composer,
  label = t.conversation.log,
  emptyTitle = t.conversation.empty,
  emptyDescription = t.conversation.emptyHint,
  meLabel = t.conversation.me,
  themLabel = t.conversation.them,
}: ConversationProps) {
  const titleId = useId();
  const slots = conversation();
  // Until hydrated the messages count as loading: their clocks and day lines are the device's.
  const hydrated = useHydrated();
  const items = (hydrated && messages) || [];
  const last = items.at(-1);
  const scroll = useMessageScroll({
    firstId: items[0] ? String(items[0].id) : undefined,
    lastId: last ? String(last.id) : undefined,
    count: items.length,
    lastIsMine: last?.author === 'me',
    indexOf: (id) => items.findIndex((item) => String(item.id) === id),
    hasOlder,
    onNearTop:
      hasOlder && !isLoadingOlder && onLoadOlder ? onLoadOlder : undefined,
  });
  const now = new Date();

  let body: ReactNode;
  if ((!hydrated || messages === undefined) && !isError) body = <LoadingLog />;
  else if (isError && items.length === 0)
    body = (
      <div className="flex h-full items-center justify-center overflow-y-auto">
        <ErrorState onRetry={onRetry} />
      </div>
    );
  else if (items.length === 0)
    body = (
      <div className="flex h-full items-center justify-center overflow-y-auto">
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    );
  else
    body = (
      <div
        ref={scroll.scroller}
        role="log"
        aria-label={label}
        aria-live={scroll.live}
        onScroll={scroll.onScroll}
        className={slots.log()}
      >
        <ol ref={scroll.content} className={slots.list()}>
          {hasOlder ? (
            <li className="flex justify-center pb-3">
              <Button
                size="sm"
                variant="ghost"
                className="pointer-coarse:h-11"
                isPending={isLoadingOlder}
                onPress={onLoadOlder}
              >
                {t.conversation.older}
              </Button>
            </li>
          ) : null}
          {rowsOf(items, now).map((row) =>
            row.kind === 'day' ? (
              // The day stays in view as an opaque band of its own: the messages pass under it, as
              // under the header, so the pill never sits on a bubble's words (round 4, on a phone).
              <li
                key={row.key}
                className="sticky top-0 z-[1] mt-1 flex justify-center bg-background py-2 first:mt-0"
              >
                <span
                  dir="auto"
                  className="rounded-full bg-surface px-3 py-1 text-xs font-medium text-muted shadow-surface"
                >
                  {row.label}
                </span>
              </li>
            ) : (
              <MessageRow
                key={row.key}
                row={row}
                meLabel={meLabel}
                themLabel={themLabel}
                onRetry={onRetryMessage}
                onOpen={onOpenAttachment}
              />
            ),
          )}
        </ol>
      </div>
    );

  const showJump = scroll.unseen > 0 || scroll.isAway;
  const jumpName =
    scroll.unseen > 0
      ? t.conversation.newMessages(formatNumber(scroll.unseen))
      : t.conversation.latest;

  return (
    <section aria-labelledby={titleId} className={slots.root()}>
      <Header
        title={title}
        titleId={titleId}
        description={description}
        status={status}
        avatar={avatar}
        actions={actions}
      />
      <div className={slots.well()}>
        {body}
        {showJump && items.length > 0 ? (
          <Button
            isIconOnly
            variant="ghost"
            className={slots.jump()}
            aria-label={jumpName}
            onPress={scroll.jumpToEnd}
          >
            <ArrowDownIcon />
            {scroll.unseen > 0 ? (
              <span aria-hidden className={slots.count()}>
                {formatNumber(scroll.unseen)}
              </span>
            ) : null}
          </Button>
        ) : null}
      </div>
      {composer ? <div className={slots.composer()}>{composer}</div> : null}
    </section>
  );
}

function MessageRow({
  row,
  meLabel,
  themLabel,
  onRetry,
  onOpen,
}: {
  row: Extract<Row, { kind: 'message' }>;
  meLabel: string;
  themLabel: string;
  onRetry: ConversationProps['onRetryMessage'];
  onOpen: ConversationProps['onOpenAttachment'];
}) {
  const { message: item, date, above, below } = row;
  const clock = formatClock(date);
  if (item.author === 'system')
    return (
      <li className="my-3 flex justify-center">
        <span
          dir="auto"
          className="max-w-[85%] rounded-full bg-default px-3 py-1 text-center text-xs text-muted text-pretty"
        >
          {item.text}
          <span aria-hidden> · </span>
          <span className="sr-only">، </span>
          {clock}
        </span>
      </li>
    );
  const files = item.attachments ?? [];
  const slots = message({
    author: item.author,
    isFirst: !above,
    isJoinedAbove: above,
    isJoinedBelow: below,
    isFailed: item.state === 'failed',
    isSending: item.state === 'sending',
    isPhotoOnly:
      !item.text && files.length > 0 && files.every((f) => f.thumbnail),
  });
  const who = item.name ?? (item.author === 'me' ? meLabel : themLabel);
  return (
    <li className={slots.row()}>
      {!above && item.name ? (
        <span aria-hidden className={slots.name()}>
          {item.name}
        </span>
      ) : null}
      <div className={slots.bubble()}>
        <span className="sr-only">
          {who}، {clock}
          {item.state === 'sending' ? `، ${t.conversation.sending}` : ''}:{' '}
        </span>
        {item.text ? (
          <p dir="auto" className="whitespace-pre-wrap break-words text-pretty">
            <MessageText text={item.text} />
          </p>
        ) : null}
        {files.length > 0 ? (
          <div
            className={
              files.filter((f) => f.thumbnail).length > 1
                ? 'grid grid-cols-2 gap-1'
                : 'flex flex-col gap-1.5'
            }
          >
            {files.map((file, index) => (
              <Attachment
                // biome-ignore lint/suspicious/noArrayIndexKey: one message's files, in a fixed order
                key={index}
                attachment={file}
                onOpen={onOpen ? () => onOpen(file, item) : undefined}
              />
            ))}
          </div>
        ) : null}
        <span
          aria-hidden
          className={`${slots.meta()} ${files.length > 0 && !item.text ? 'px-2 pb-1' : ''}`}
        >
          {item.state === 'sending' ? <SendingMark /> : null}
          {clock}
        </span>
      </div>
      {item.state === 'failed' ? (
        <div className={slots.failed()}>
          <span>{t.conversation.failed}</span>
          {onRetry ? (
            <Button
              size="sm"
              variant="ghost"
              className="pointer-coarse:h-11"
              onPress={() => onRetry(item)}
            >
              {t.conversation.retry}
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
