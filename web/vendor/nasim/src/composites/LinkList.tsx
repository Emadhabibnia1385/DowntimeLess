'use client';

import { type ReactNode, useId } from 'react';
import { Button as AriaButton, Link as AriaLink } from 'react-aria-components';
import { tv } from 'tailwind-variants';
import { ForwardIcon } from '../icons';
import { Avatar, Skeleton } from '../primitives';
import { formatNumber, t } from '../strings';

const linkList = tv({
  slots: {
    root: 'flex flex-col gap-2',
    title: 'px-1 text-sm font-semibold text-muted',
    list: '',
    item: '',
    row: [
      'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start text-foreground no-underline outline-none',
      'transition-colors motion-reduce:transition-none',
      // outline-solid too: outline-none above leaves Tailwind's outline style at none, so the width alone draws nothing.
      'data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-solid data-[focus-visible=true]:-outline-offset-2 data-[focus-visible=true]:outline-focus',
      'data-[disabled=true]:cursor-default data-[disabled=true]:opacity-50',
    ],
    lead: 'grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-soft-foreground [&>svg]:size-5',
    text: 'flex min-w-0 flex-1 flex-col gap-0.5',
    label: 'font-medium',
    description: 'text-sm text-muted text-pretty',
    value: 'shrink-0 text-sm text-muted',
    count:
      'min-w-7 shrink-0 rounded-full px-2 py-0.5 text-center text-sm tabular-nums',
    chevron: 'size-5 shrink-0 text-muted rtl:rotate-180',
    empty: 'px-4 py-6 text-center text-sm text-muted',
  },
  variants: {
    layout: {
      // One card of rows: a menu of places, a profile's links, what waits.
      list: {
        list: 'flex flex-col divide-y divide-separator overflow-hidden rounded-2xl bg-surface shadow-surface',
      },
      // A card per row from sm up: a home page's tiles.
      grid: {
        list: 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3',
        item: 'flex overflow-hidden rounded-2xl bg-surface shadow-surface',
      },
    },
    pressable: {
      true: {
        row: 'cursor-pointer data-[hovered=true]:bg-default data-[pressed=true]:bg-default',
      },
    },
    // Nothing waits: the words go quiet and the figure loses its pill (the dashboard's waiting panel).
    waiting: {
      true: {
        count: 'bg-accent-soft font-semibold text-accent-soft-foreground',
      },
      false: { count: 'text-muted' },
    },
  },
  defaultVariants: { layout: 'list' },
});

export type LinkListItem = {
  /** Only needed when labels repeat; rows are keyed by label otherwise. */
  id?: string;
  label: string;
  /** A second line: a hint, a handle, a date. */
  description?: ReactNode;
  /** Decorative, drawn on a soft disc at the start. */
  icon?: ReactNode;
  /** A person's photo at the start instead of an icon; its initial stands in while it loads, fails or is `''`. */
  image?: string;
  /** What the row says at its end: a figure, a date, a StatusChip. */
  value?: ReactNode;
  /** A count drawn as a badge at the end (what waits); a zero is quiet, or gone with `hideZero`. */
  count?: number;
  /** Where the row goes, through NasimApp's router. */
  href?: string;
  /** What the row does, when it does not go somewhere (opens a sheet). */
  onPress?: () => void;
  isDisabled?: boolean;
};

type LinkListProps = {
  items: readonly LinkListItem[];
  /** The group's heading, above the rows; it names the list. */
  title?: string;
  /** Heading level of the title: "h2" (default), or "h3" inside a section. */
  as?: 'h2' | 'h3';
  /** Names the list for a screen reader when there is no title. */
  'aria-label'?: string;
  /** Rows whose `count` is 0 are left out. */
  hideZero?: boolean;
  /** Holds the shape with placeholder rows while the items load. */
  isLoading?: boolean;
  /** Said when there is no row; defaults to «موردی برای نمایش نیست.». */
  emptyText?: ReactNode;
  /** `"list"` (default): one card of rows. `"grid"`: a card per row, in columns from sm up. */
  layout?: 'list' | 'grid';
  className?: string;
};

// Rows a person presses to go somewhere or do something: a lead (icon or photo), a label and its line,
// an end (a value, a count, a status) and a chevron that points the way the text reads. Replaces pressable
// cards built from copied class strings.
export function LinkList({
  items,
  title,
  as: Heading = 'h2',
  'aria-label': ariaLabel,
  hideZero,
  isLoading,
  emptyText = t.linkList.empty,
  layout,
  className,
}: LinkListProps) {
  const titleId = useId();
  const slots = linkList({ layout });
  const rows = hideZero ? items.filter((item) => item.count !== 0) : items;
  const named = title
    ? { 'aria-labelledby': titleId }
    : { 'aria-label': ariaLabel };
  return (
    <div className={slots.root({ className })}>
      {title ? (
        <Heading id={titleId} className={slots.title()}>
          {title}
        </Heading>
      ) : null}
      {isLoading ? (
        <ul {...named} aria-busy className={slots.list()}>
          {[0, 1, 2].map((index) => (
            <li key={index} className={slots.item()}>
              <div className={slots.row()}>
                <Skeleton
                  aria-hidden
                  className="size-10 shrink-0 rounded-full"
                />
                <span className={slots.text()}>
                  <Skeleton aria-hidden className="h-4 w-2/5 rounded-md" />
                  <Skeleton aria-hidden className="h-3 w-3/5 rounded-md" />
                </span>
              </div>
            </li>
          ))}
          <li className="sr-only">{t.linkList.loading}</li>
        </ul>
      ) : rows.length === 0 ? (
        <div className={slots.list()}>
          <p className={slots.empty()}>{emptyText}</p>
        </div>
      ) : (
        <ul {...named} className={slots.list()}>
          {rows.map((item) => (
            <li key={item.id ?? item.label} className={slots.item()}>
              <Row item={item} layout={layout} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({
  item,
  layout,
}: {
  item: LinkListItem;
  layout: LinkListProps['layout'];
}) {
  const { href, onPress, isDisabled } = item;
  const pressable = Boolean(href || onPress);
  const slots = linkList({
    layout,
    pressable,
    waiting: (item.count ?? 0) > 0,
  });
  const inner = (
    <>
      {item.image !== undefined ? (
        <Avatar size="md" aria-hidden className="shrink-0">
          {item.image ? <Avatar.Image src={item.image} alt="" /> : null}
          <Avatar.Fallback>{item.label.slice(0, 1)}</Avatar.Fallback>
        </Avatar>
      ) : item.icon ? (
        <span aria-hidden className={slots.lead()}>
          {item.icon}
        </span>
      ) : null}
      <span className={slots.text()}>
        <span className={slots.label()}>{item.label}</span>
        {item.description ? (
          <span className={slots.description()}>{item.description}</span>
        ) : null}
      </span>
      {item.value !== undefined && item.value !== null ? (
        <span className={slots.value()}>{item.value}</span>
      ) : null}
      {item.count !== undefined ? (
        <span className={slots.count()}>{formatNumber(item.count)}</span>
      ) : null}
      {pressable ? (
        <ForwardIcon aria-hidden className={slots.chevron()} />
      ) : null}
    </>
  );
  if (href)
    return (
      <AriaLink href={href} isDisabled={isDisabled} className={slots.row()}>
        {inner}
      </AriaLink>
    );
  if (onPress)
    return (
      <AriaButton
        onPress={onPress}
        isDisabled={isDisabled}
        className={slots.row()}
      >
        {inner}
      </AriaButton>
    );
  return <div className={slots.row()}>{inner}</div>;
}
