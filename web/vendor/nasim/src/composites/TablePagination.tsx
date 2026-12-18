'use client';

import { Label, ListBox, Pagination } from '@heroui/react';
import { type ReactNode, useRef } from 'react';
import { Link } from 'react-aria-components';
import { tv } from 'tailwind-variants';
import { Select } from '../primitives';
import { formatNumber, t } from '../strings';
import { LoadMore, type PageMore } from './LoadMore';
import { Pager } from './Pager';
import { useFocusOffDisabled } from './useFocusOffDisabled';
import { useIsNarrow } from './useIsNarrow';

/** The previous and next buttons with the page in words, for a list that knows its page count. */
type PageCount = {
  page: number;
  pageCount: number;
  onPageChange?: (page: number) => void;
  /** A list rendered on the server: each page is a link to this address. */
  pageHref?: (page: number) => string;
};

/** Numbered pages, a summary of the rows shown and, with `pageSizes`, a choice of how many. */
type PageTotal = {
  page: number;
  /** How many rows there are in all, across the pages. */
  total: number;
  pageSize: number;
  /** The sizes offered (`[10, 20, 50]`); leave out for a fixed size. */
  pageSizes?: readonly number[];
  onPageChange?: (page: number) => void;
  /** The screen goes back to page 1 itself: the page chosen may not exist at the new size. */
  onPageSizeChange?: (size: number) => void;
  /** A list rendered on the server: each page is a link to this address. */
  pageHref?: (page: number) => string;
};

/** A cursor API: no total and no page count, only whether a page follows. */
type PageCursor = {
  page: number;
  hasNext: boolean;
  /** By default, any page after the first. */
  hasPrevious?: boolean;
  /** The next page is being fetched; the page number says so. */
  isFetching?: boolean;
  onNext?: () => void;
  onPrevious?: () => void;
  /** A list rendered on the server: previous and next are links. */
  nextHref?: string;
  previousHref?: string;
};

// Each form's keys are absent from the others, so a literal that mixes two (a `total` beside
// `hasMore`) is a type error instead of a form silently ignored.
type Without<Keys extends string> = { [Key in Keys]?: never };

export type DataPagination =
  | (PageCount & Without<'total' | 'pageSize' | 'hasNext' | 'hasMore'>)
  | (PageTotal & Without<'pageCount' | 'hasNext' | 'hasMore'>)
  | (PageCursor & Without<'total' | 'pageSize' | 'pageCount' | 'hasMore'>)
  | (PageMore &
      Without<'page' | 'total' | 'pageSize' | 'pageCount' | 'hasNext'>);

const footer = tv({
  slots: {
    root: 'flex-wrap gap-y-3',
    // On a phone the size and the range share one line, end to end: the range wrapped above the select
    // and floated there (audit D18).
    start:
      'flex items-center gap-x-4 gap-y-2 max-sm:w-full max-sm:justify-between sm:flex-wrap sm:self-center',
    size: 'flex-row items-center gap-2',
    sizeLabel: 'text-sm text-muted',
    sizeTrigger: 'min-w-20',
    // 44px on a coarse pointer, as every other control (a page link is 36px or 32px by default).
    item: 'pointer-coarse:size-11',
    nav: 'pointer-coarse:size-auto pointer-coarse:min-h-11 pointer-coarse:min-w-11',
    label: 'max-sm:sr-only',
    // HeroUI draws its chevrons for left-to-right text: turned here too, so previous points to the
    // start (right) and next to the end (left) without relying on its stylesheet.
    // `:dir(ltr)` undoes it where an ltr frame sits in an rtl page (`rtl:` matches any descendant of one).
    chevron: 'rtl:rotate-180 [&:dir(ltr)]:rotate-0',
  },
});

const slots = footer();

const SLOTS_PER_SIBLING = 2;

// The numbers to draw, the ellipsis as null. The count of slots stays the same wherever the page is
// (first, last, the page and its neighbours, two gaps), so the row does not jump while paging.
function pageItems(page: number, count: number, siblings: number) {
  const slotCount = siblings * SLOTS_PER_SIBLING + 5;
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => from + index);
  if (count <= slotCount) return range(1, count);
  const left = Math.max(page - siblings, 1);
  const right = Math.min(page + siblings, count);
  const gapLeft = left > 3;
  const gapRight = right < count - 2;
  const edge = 3 + siblings * SLOTS_PER_SIBLING;
  if (!gapLeft && gapRight) return [...range(1, edge), null, count];
  if (gapLeft && !gapRight) return [1, null, ...range(count - edge + 1, count)];
  return [1, null, ...range(left, right), null, count];
}

type PageControl = {
  /** The page it goes to. */
  to: number;
  className: string;
  label?: string;
  isActive?: boolean;
  isDisabled?: boolean;
  kind: 'page' | 'previous' | 'next';
  children: ReactNode;
};

// HeroUI's page controls are buttons; a list rendered on the server needs the same look as links
// (through Nasim's router bridge, so a client app still navigates without a page load).
function PageLinkTo({
  href,
  to,
  className,
  label,
  isActive,
  kind,
  children,
}: PageControl & { href: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
      data-active={isActive ? 'true' : undefined}
      data-page={to}
      className={[
        'pagination__link',
        kind !== 'page' && 'pagination__link--nav',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </Link>
  );
}

function PageNumbers({
  page,
  pageCount,
  onPageChange,
  pageHref,
  onPress,
}: {
  page: number;
  pageCount: number;
  onPageChange?: (page: number) => void;
  pageHref?: (page: number) => string;
  onPress: () => void;
}) {
  const narrow = useIsNarrow('sm');
  const items = pageItems(page, pageCount, narrow ? 0 : 1);
  const control = (props: PageControl) => {
    if (pageHref && !props.isDisabled)
      return <PageLinkTo {...props} href={pageHref(props.to)} />;
    const Part =
      props.kind === 'previous'
        ? Pagination.Previous
        : props.kind === 'next'
          ? Pagination.Next
          : Pagination.Link;
    return (
      <Part
        className={props.className}
        aria-label={props.label}
        isActive={props.isActive}
        isDisabled={props.isDisabled}
        onPress={() => {
          onPress();
          onPageChange?.(props.to);
        }}
      >
        {props.children}
      </Part>
    );
  };
  return (
    <Pagination.Content>
      <Pagination.Item>
        {control({
          kind: 'previous',
          to: page - 1,
          className: slots.nav(),
          isDisabled: page <= 1,
          label: pageHref ? t.pager.previous : undefined,
          children: (
            <>
              <Pagination.PreviousIcon className={slots.chevron()} />
              <span className={slots.label()}>{t.pager.previous}</span>
            </>
          ),
        })}
      </Pagination.Item>
      {items.map((item, index) =>
        item === null ? (
          <Pagination.Item key={`gap-${index}`}>
            <Pagination.Ellipsis className={slots.item()} />
          </Pagination.Item>
        ) : (
          <Pagination.Item key={item}>
            {control({
              kind: 'page',
              to: item,
              className: slots.item(),
              label: t.pager.page(formatNumber(item)),
              isActive: item === page,
              children: formatNumber(item),
            })}
          </Pagination.Item>
        ),
      )}
      <Pagination.Item>
        {control({
          kind: 'next',
          to: page + 1,
          className: slots.nav(),
          isDisabled: page >= pageCount,
          label: pageHref ? t.pager.next : undefined,
          children: (
            <>
              <span className={slots.label()}>{t.pager.next}</span>
              <Pagination.NextIcon className={slots.chevron()} />
            </>
          ),
        })}
      </Pagination.Item>
    </Pagination.Content>
  );
}

function PageSize({
  value,
  sizes,
  onChange,
}: {
  value: number;
  sizes: readonly number[];
  onChange: (size: number) => void;
}) {
  return (
    <Select
      className={slots.size()}
      value={String(value)}
      onChange={(key) => {
        if (key !== null) onChange(Number(key));
      }}
    >
      <Label className={slots.sizeLabel()}>{t.table.pageSize}</Label>
      <Select.Trigger className={slots.sizeTrigger()}>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {sizes.map((size) => (
            <ListBox.Item
              key={size}
              id={String(size)}
              textValue={formatNumber(size)}
            >
              {formatNumber(size)}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

const pageCountOf = (pagination: PageTotal) =>
  Math.max(1, Math.ceil(pagination.total / pagination.pageSize));

function Numbered({
  className,
  page: asked,
  total,
  pageSize,
  pageSizes,
  onPageChange,
  onPageSizeChange,
  pageHref,
}: PageTotal & { className?: string }) {
  const root = useRef<HTMLElement>(null);
  const pageCount = pageCountOf({ total, pageSize, page: asked });
  const page = Math.min(Math.max(asked, 1), pageCount);
  // Previous pressed onto the first page (or next onto the last) is disabled under the focus.
  const pressed = useFocusOffDisabled(root, page, (nav) =>
    nav.querySelector<HTMLElement>('[aria-current="page"]'),
  );
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <Pagination
      ref={root}
      aria-label={t.pager.label}
      className={slots.root({ className })}
    >
      <div className={slots.start()}>
        {pageSizes && onPageSizeChange ? (
          <PageSize
            value={pageSize}
            sizes={pageSizes}
            onChange={onPageSizeChange}
          />
        ) : null}
        <Pagination.Summary aria-live="polite" className="self-center">
          {t.table.summary(
            formatNumber(from),
            formatNumber(to),
            formatNumber(total),
          )}
        </Pagination.Summary>
      </div>
      {pageCount > 1 ? (
        <PageNumbers
          page={page}
          pageCount={pageCount}
          onPageChange={onPageChange}
          pageHref={pageHref}
          onPress={pressed}
        />
      ) : null}
    </Pagination>
  );
}

/** Whether there is anything to draw: previous and next only past one page, numbers once there is a total. */
export function hasPagination(pagination: DataPagination): boolean {
  if (pagination.total !== undefined) return pagination.total > 0;
  if (pagination.hasMore !== undefined) return true;
  if (pagination.hasNext !== undefined)
    return (
      pagination.hasNext || (pagination.hasPrevious ?? pagination.page > 1)
    );
  return pagination.pageCount > 1;
}

/**
 * A page that came back empty although it is not the first (its last rows were deleted, or an old
 * link): the step to the last page that exists, or none.
 */
export function stepBack(pagination: DataPagination): (() => void) | undefined {
  if (pagination.hasMore !== undefined || pagination.page <= 1)
    return undefined;
  if (pagination.hasNext !== undefined)
    return pagination.hasNext ? undefined : pagination.onPrevious;
  const last =
    pagination.total !== undefined
      ? pageCountOf(pagination)
      : pagination.pageCount;
  const { onPageChange } = pagination;
  return pagination.page > last && onPageChange
    ? () => onPageChange(last)
    : undefined;
}

// Under a table or a list of cards: numbered pages when the list knows its total, previous and next
// for a page count or a cursor, a «نمایش بیشتر» button for a list that grows.
export function TablePagination({
  pagination,
  rowCount,
  className,
}: {
  pagination: DataPagination;
  /** The rows on screen, so a load says how many came. */
  rowCount: number;
  className?: string;
}) {
  if (pagination.total !== undefined)
    return <Numbered {...pagination} className={className} />;
  if (pagination.hasMore !== undefined)
    return (
      <LoadMore {...pagination} rowCount={rowCount} className={className} />
    );
  if (pagination.hasNext !== undefined)
    return <Pager {...pagination} className={className} />;
  const { page, pageCount, onPageChange, pageHref } = pagination;
  return (
    <Pager
      page={page}
      pageCount={pageCount}
      onPrevious={() => onPageChange?.(page - 1)}
      onNext={() => onPageChange?.(page + 1)}
      previousHref={pageHref?.(page - 1)}
      nextHref={pageHref?.(page + 1)}
      className={className}
    />
  );
}
