'use client';

import { Checkbox, type Selection, Table } from '@heroui/react';
import {
  type KeyboardEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocale } from 'react-aria-components';
import { Button } from '../primitives';
import { type CellDir, DirCell } from './cellDir';
import { ChevronDownIcon } from '../icons';
import { formatNumber, t } from '../strings';
import { DataCards, SelectAll } from './DataCards';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Notice } from './Notice';
import { watchScrollEdges } from './scrollEdges';
import { watchStickyHeader } from './stickyHeader';
import { isChosen, mergePage } from './selection';
import { SelectionNote } from './SelectionNote';
import { SkeletonRows, TableSkeleton } from './Skeletons';
import {
  type DataPagination,
  hasPagination,
  stepBack,
  TablePagination,
} from './TablePagination';
import { useFocusRescue } from './useFocusRescue';
import { useIsNarrow } from './useIsNarrow';

/** The column a list is ordered by and the direction; the same value serves headers and a sort menu. */
export type SortDescriptor = {
  column: string;
  direction: 'ascending' | 'descending';
};

export type DataColumn<T> = {
  id: string;
  /** A sortable column's header is a string: a screen reader hears it when the sort changes. */
  header: ReactNode;
  /** The header as words, for a header that is not a string: the sort menu names the column by it. */
  textValue?: string;
  cell: (row: T) => ReactNode;
  /** Figures and amounts line up at the end. */
  align?: 'start' | 'end';
  /** Exactly one column should name the row for a screen reader. */
  isRowHeader?: boolean;
  /** The header becomes a sort control; the screen orders the rows (see `sortDescriptor`). */
  allowsSorting?: boolean;
  className?: string;
  /** The row's buttons. On a card they sit in the footer instead of being a label and value pair. */
  isActions?: boolean;
  /**
   * With isActions: the cell is the row's menu (a RowActions, however the screen wraps it), so on a
   * card it rides in the row's header as one small control instead of the footer.
   */
  isRowMenu?: boolean;
  /** Leave the column out of a card (it is still a column of the table). */
  hideOnCard?: boolean;
  /**
   * A cell that explains itself (a status chip, a usage bar): on a card it sits beside the title, without
   * its label, while the other fields wait behind the row's expander.
   */
  cardSummary?: boolean;
  /**
   * The direction the column's values read in, in the table, its cards and its alignment unchanged:
   * `"ltr"` for Latin values in a right-to-left table (ids, usernames, addresses, links), which then keep
   * their order and their Latin digits; `"rtl"` for Persian words in a left-to-right one. By default a
   * value follows the table.
   */
  dir?: CellDir;
  /** A CSS length: the column is this wide on every page («8rem»). */
  width?: string;
  /** A CSS length: the column is never narrower («10rem»), whatever the page's rows hold. */
  minWidth?: string;
  /**
   * How much the column matters when the table is narrower than its columns, with `fit="drop"`: the
   * `"low"` ones are left out first, then the `"medium"` ones (the default), from the last; `"high"`
   * ones, the row header and the actions are never left out.
   */
  priority?: 'high' | 'medium' | 'low';
};

/**
 * A heading row with rows under it (a category and its products). Its `label` sits in the row-header
 * column with the button that opens and closes it; `cells` fill other columns by id (the category's
 * discount, its per-GB price), and may hold an `EditableCell`.
 */
export type DataGroup<T> = {
  /** Unique among the groups; it may repeat a row id (it is kept apart inside the table, see GROUP_KEY). */
  id: string;
  label: ReactNode;
  cells?: Readonly<Record<string, ReactNode>>;
  rows: readonly T[];
};

type DataTableProps<T> = {
  /** Names the table: its visible heading is a good choice. */
  ariaLabel: string;
  columns: readonly DataColumn<T>[];
  /** The rows; leave it out when `groups` holds them. `undefined` while they load. */
  rows?: readonly T[] | undefined;
  /**
   * The rows under heading rows of their own, each group open until its button closes it (Enter or Space
   * on it; a screen reader hears it open or closed). On cards each group is a headed list. Paging,
   * sorting and selection act on the rows; a heading row is never chosen, and select-all takes the rows
   * of the open groups.
   */
  groups?: readonly DataGroup<T>[];
  getRowId: (row: T) => string;
  /**
   * Of the list's request. With no rows yet, loading draws skeleton rows and error the error state. With
   * rows on screen (these, or the last ones this table drew) loading keeps them, busy, and error keeps them
   * under a notice with a retry: a page change or a failed refresh never blanks the list.
   */
  status: 'loading' | 'error' | 'ready';
  /** A refetch runs while rows are shown (TanStack's `isFetching`): the rows stay, marked busy. */
  isRefreshing?: boolean;
  onRetry?: () => void;
  /** Replaces the default error state, for a screen that words its own errors. */
  errorState?: ReactNode;
  /**
   * Given while a search or a filter narrows the list: an empty list then says nothing matches and offers
   * «پاک کردن فیلترها», instead of the empty state of a list that has nothing yet.
   */
  onClearFilters?: () => void;
  /** Replaces that "no results" view, for a screen that words its own. */
  noResults?: ReactNode;
  /** The empty state's explanation: words, or a node with a link in it. */
  empty?: ReactNode;
  /** A short heading above it («هنوز فاکتوری ندارید»). */
  emptyTitle?: string;
  emptyIcon?: ReactNode;
  /** The next step, as an element (a button or a link). */
  emptyAction?: ReactNode;
  /**
   * `{ page, pageCount, onPageChange }` adds previous and next under the rows. With `total` and
   * `pageSize` (and `pageSizes`, `onPageSizeChange` for a choice of size) it is numbered pages, a
   * summary of the rows shown and the page size select.
   */
  pagination?: DataPagination;
  /** The ordering the rows already have, as `{ column, direction }`; none while the list is unordered. */
  sortDescriptor?: SortDescriptor;
  /** A header was pressed: the first press on a column sorts ascending, the next flips it. */
  onSortChange?: (descriptor: SortDescriptor) => void;
  /**
   * A list rendered on the server: each sortable header is a link to the list sorted by its column
   * (`listHref` with `toggleSort` builds it), so sorting works without client state.
   */
  sortHref?: (column: string) => string;
  /**
   * A CSS length («32rem», «70dvh»): the rows scroll inside a region that tall and the header stays in
   * view. Without it the table is as tall as its rows. Cards never scroll inside themselves.
   */
  maxHeight?: string;
  /**
   * A row opens its detail: a press on it, or Enter on it, reports its id (on a card, a press on its
   * title). A button inside a cell keeps its own press. While rows are chosen a press on a row
   * chooses it instead, as in React Aria.
   */
  onRowAction?: (id: string) => void;
  /**
   * The chosen row ids, across pages. Selection is on when `onSelectionChange` is given: a checkbox per
   * row and a select-all in the header (above the list on cards) that adds or removes this page's rows
   * only. `"all"` is every row that matches, after `onSelectAllMatching`; what is reported is always ids.
   */
  selectedKeys?: ReadonlySet<string> | 'all';
  onSelectionChange?: (keys: Set<string>) => void;
  /**
   * With `pagination.total`: once the page is chosen, a line offers «انتخاب همهٔ ۳۲۰ مورد»; the screen
   * then passes `selectedKeys="all"` and acts on its search and filters, not on ids.
   */
  onSelectAllMatching?: () => void;
  /** At most this many rows are chosen together: the rest are locked, and a line says why. */
  maxSelected?: number;
  /**
   * A row that cannot be chosen (a twin of another receipt): its checkbox is drawn disabled and
   * select-all leaves it out. It still opens through `onRowAction`. Rows are choosable by default.
   */
  isRowSelectable?: (row: T) => boolean;
  /**
   * Below this breakpoint each row is a line of one list (the row header as its title, the
   * `cardSummary` cells beside it, the other columns as labelled values behind an expander, the
   * `isActions` columns as its kebab and footer) so nothing scrolls sideways on a phone.
   */
  cards?: 'sm' | 'md';
  /**
   * React Aria's prop. `"tab"` (the default, HeroUI's): every control in a cell is a tab stop, and React
   * Aria keeps the arrows, Home, End and Escape inside a focused control. `"arrow"`: the table is one
   * tab stop, the arrows move between cells and into their controls (WAI-ARIA APG «Grid»); for a long
   * table with few controls per row, where tabbing through every row is a chore.
   */
  keyboardNavigationBehavior?: 'tab' | 'arrow';
  /**
   * `"compact"` draws shorter rows, for a long list read line by line (a log, a ledger).
   * @default 'comfortable'
   */
  density?: 'comfortable' | 'compact';
  /**
   * A table wider than its frame: `"scroll"` (the default) scrolls sideways under a fade; `"drop"` leaves
   * columns out by their `priority`, least important first, until the rest fit (and scrolls only if they
   * still do not). Put what a dropped column says in the row's detail (`onRowAction`).
   * @default 'scroll'
   */
  fit?: 'scroll' | 'drop';
  /**
   * What `cards` measures: `"window"` (the default) the viewport; `"frame"` the table's own width, for a
   * table in a side panel or a narrow column, which turns to cards when it, not the window, is narrow.
   * @default 'window'
   */
  cardsBy?: 'window' | 'frame';
  className?: string;
};

// Printable: React Aria writes keys into `id` and `data-key`, where a NUL would be U+FFFD after the HTML
// parser and the server's markup would not match the client's. A row is never taken for a group: a key
// is a group's only when it is one of `groupKeys`, so only a row id equal to this prefix plus a group's
// id could collide.
const GROUP_KEY = '__nasim-group:';
const BREAKPOINT = { sm: 640, md: 768 } as const;

// Whether the box's parent is narrower than the breakpoint. Measured on the parent: the table's own
// frame changes from table to cards and back, its parent does not.
function useFrameNarrow(
  frame: { current: HTMLElement | null },
  below: 'sm' | 'md' | undefined,
  isOn: boolean,
) {
  const [narrow, setNarrow] = useState(false);
  // Checked after every render, not once: the skeleton and the error state have no frame, so the
  // parent is only there once rows come, which is how every real list starts.
  const watched = useRef<{ parent: Element | null; stop?: () => void }>({
    parent: null,
  });
  useLayoutEffect(() => {
    const parent = (isOn && below && frame.current?.parentElement) || null;
    if (parent === watched.current.parent) return;
    watched.current.stop?.();
    watched.current = { parent };
    if (!parent || !below) return;
    const check = () => setNarrow(parent.clientWidth < BREAKPOINT[below]);
    check();
    const sizes = new ResizeObserver(check);
    sizes.observe(parent);
    watched.current.stop = () => sizes.disconnect();
  });
  useEffect(() => () => watched.current.stop?.(), []);
  return narrow;
}

const SELECT_COLUMN = '__select';

// The next column `fit="drop"` leaves out, or undefined when nothing more may go.
function nextToDrop<T>(
  columns: readonly DataColumn<T>[],
  hidden: ReadonlySet<string>,
): string | undefined {
  const shown = columns.filter((column) => !hidden.has(column.id));
  if (shown.length <= 1) return undefined;
  // The column that names the row stays: the marked one, else the first (a card's title too).
  const named = columns.find((column) => column.isRowHeader) ?? columns[0];
  for (const priority of ['low', 'medium'] as const) {
    const column = shown.findLast(
      (one) =>
        (one.priority ?? 'medium') === priority &&
        one !== named &&
        !one.isActions,
    );
    if (column) return column.id;
  }
  return undefined;
}

// Both watchers of the box around the scroller, as one stable ref callback.
function watchFrame(box: HTMLDivElement | null) {
  const edges = watchScrollEdges(box);
  const header = watchStickyHeader(box);
  return () => {
    edges?.();
    header?.();
  };
}

const PRESSABLE =
  'a,button,input,select,textarea,label,summary,[role=button],[role=link],[role=checkbox],[role=switch],[role=menuitem]';

// A row that opens or is chosen by a press would take the press of a plain link or button in its cell
// too (React Aria's own buttons already keep theirs): the cell stops what its pressable parts begin.
function keepOwnPress(event: SyntheticEvent) {
  const hit = (event.target as Element).closest(PRESSABLE);
  if (hit && event.currentTarget.contains(hit)) event.stopPropagation();
}

// React Aria's grid hands a focus that lands on a control inside a cell over to a row (the first one when
// the grid had none), so a keyboard could never rest on a button there. Focus that comes to a pressable
// part stays with it.
function keepOwnFocus(event: SyntheticEvent) {
  if ((event.target as Element).closest(PRESSABLE)) event.stopPropagation();
}

// What a control inside a cell types into, and of those, what also takes the up and down arrows.
const TEXT_ENTRY =
  'input:not([type=button],[type=checkbox],[type=radio],[type=submit],[type=reset],[type=image],[type=file],[type=color]),textarea,select,[contenteditable=""],[contenteditable="true"],[role=textbox],[role=combobox],[role=spinbutton],[role=slider]';
const VALUE_CONTROL =
  'textarea,select,input[type=number],input[type=range],[role=spinbutton],[role=slider]';
const GRID_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);
const LEAVE_KEYS = new Set(['Escape', 'Tab']);
const ROW_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown']);

// An arrow that cannot move the caret further (it is at that end of the text) moves to the next cell,
// as in a spreadsheet, so a column of fields does not hold a keyboard in it.
function isAtEdge(control: Element, key: string) {
  if (!(control instanceof HTMLInputElement)) return false;
  const { selectionStart: start, selectionEnd: end, value } = control;
  if (start === null || start !== end) return false;
  const rtl = control.closest('[dir]')?.getAttribute('dir') === 'rtl';
  const forward = (key === 'ArrowRight') !== rtl;
  return forward ? start === value.length : start === 0;
}

// The keys a control inside a cell uses itself (B11): Enter and Space for a button (the keys that
// would open or choose its row), everything but Escape and Tab for a field (a single-line one leaves
// the rows' keys to the grid, and an arrow at the edge of its text). The grid gets the rest: its
// arrows, Home and End, Escape that clears the selection, Tab.
function ownsKey(control: Element, key: string) {
  if (!control.matches(TEXT_ENTRY)) return key === 'Enter' || key === ' ';
  if (LEAVE_KEYS.has(key)) return false;
  if (control.matches(VALUE_CONTROL)) return true;
  if (ROW_KEYS.has(key)) return false;
  return !(
    (key === 'ArrowLeft' || key === 'ArrowRight') &&
    isAtEdge(control, key)
  );
}

// With tab navigation Tab also stays with the control: the browser then moves to the next control,
// where React Aria's grid would send the focus past its last one and skip the rows between.
function keepOwnKeys(event: KeyboardEvent, isTabStop: boolean) {
  const control = event.target as Element;
  const hit = control.closest(PRESSABLE);
  if (
    hit &&
    event.currentTarget.contains(hit) &&
    (ownsKey(control, event.key) || (isTabStop && event.key === 'Tab'))
  )
    event.stopPropagation();
}

// Runs before React Aria's cell, which moves the focus on the arrows. A field keeps its caret keys.
// For the others, the cell of the control is made the grid's focused one first: the focus that came
// to the control was kept from the grid (keepOwnFocus), so the grid would move from an older row.
function guardCellKeys(event: KeyboardEvent<HTMLElement>) {
  const control = event.target as HTMLElement;
  const cell = control.closest<HTMLElement>('[role=gridcell]');
  if (!cell || cell === control || !GRID_KEYS.has(event.key)) return;
  if (ownsKey(control, event.key)) {
    event.stopPropagation();
    return;
  }
  cell.focus({ preventScroll: true });
  control.focus({ preventScroll: true });
}

function OwnPress({
  isTabStop,
  children,
}: {
  isTabStop: boolean;
  children: ReactNode;
}) {
  const keys = (event: KeyboardEvent) => keepOwnKeys(event, isTabStop);
  return (
    <span
      className="contents"
      onPointerDown={keepOwnPress}
      onMouseDown={keepOwnPress}
      onClick={keepOwnPress}
      onKeyDown={keys}
      onKeyUp={keys}
      onFocus={keepOwnFocus}
    >
      {children}
    </span>
  );
}

// The open/close button of a group, its name and how many rows it holds. Closed, its chevron points
// along the reading direction, as a disclosure's does.
function GroupToggle({
  label,
  count,
  isOpen,
  onToggle,
}: {
  label: ReactNode;
  count: number;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onToggle}
      className="-mx-1 inline-flex min-h-8 items-center gap-2 rounded-lg px-1 font-semibold text-foreground outline-none focus-visible:shadow-[0_0_0_2px_var(--focus)]"
    >
      <ChevronDownIcon
        aria-hidden
        className={[
          'size-4 shrink-0 text-muted transition-transform motion-reduce:transition-none',
          // `:dir()` reads the real direction; Tailwind's `rtl:` also matches inside an ltr frame on an
          // rtl page, and its zero specificity lost to the plain rotation.
          isOpen ? '' : '-rotate-90 [&:dir(rtl)]:rotate-90',
        ].join(' ')}
      />
      {label}
      <span className="text-xs font-normal text-muted tabular-nums">
        {t.table.groupCount(formatNumber(count))}
      </span>
    </button>
  );
}

function EmptyView({
  empty,
  emptyTitle,
  emptyIcon,
  emptyAction,
}: Pick<
  DataTableProps<unknown>,
  'empty' | 'emptyTitle' | 'emptyIcon' | 'emptyAction'
>) {
  return (
    <div className="p-4">
      <EmptyState
        title={
          emptyTitle ?? (typeof empty === 'string' ? empty : t.state.emptyTable)
        }
        description={
          emptyTitle || typeof empty !== 'string' ? empty : undefined
        }
        icon={emptyIcon}
      />
      {emptyAction ? (
        <div className="flex justify-center pb-4">{emptyAction}</div>
      ) : null}
    </div>
  );
}

function NoResults({ onClearFilters }: { onClearFilters: () => void }) {
  return (
    <div className="p-4">
      <EmptyState
        title={t.state.noResultsTitle}
        description={t.state.noResults}
        action={{ label: t.state.clearFilters, onPress: onClearFilters }}
      />
    </div>
  );
}

// Rows stay on screen after a failed refresh: what failed is shown above them, with a retry. It has no
// role: a status mounted together with its words is skipped by many screen readers (see Announcer).
function StaleNotice({ onRetry }: { onRetry?: () => void }) {
  return (
    <Notice tone="warning" title={t.state.refreshFailed}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {t.state.staleRows}
        {onRetry ? (
          <Button size="sm" variant="secondary" onPress={onRetry}>
            {t.common.retry}
          </Button>
        ) : null}
      </span>
    </Notice>
  );
}

// One polite region that is there before it speaks, so a failed refresh is heard. It empties while a
// retry runs (TanStack keeps status 'error' then), so a second failure is a change too.
function Announcer({ isFailed }: { isFailed: boolean }) {
  return (
    <span role="status" className="sr-only">
      {isFailed ? t.state.refreshFailed : ''}
    </span>
  );
}

// A thin line over the top edge while rows are refetched: a sign of work that moves nothing.
function BusyLine() {
  return (
    <span
      aria-hidden
      data-slot="list-busy"
      className="pointer-events-none absolute inset-x-3 top-0 z-20 h-0.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none"
    />
  );
}

// A data table on React Aria's grid: keyboard navigation, RTL aware. A wide table scrolls sideways
// inside its own region, its cells never wrap digit by digit.
export function DataTable<T>({
  ariaLabel,
  columns,
  rows: rowsIn,
  groups,
  getRowId,
  status,
  isRefreshing = false,
  onRetry,
  errorState,
  onClearFilters,
  noResults,
  empty,
  emptyTitle,
  emptyIcon,
  emptyAction,
  pagination,
  selectedKeys,
  onSelectionChange,
  onSelectAllMatching,
  maxSelected,
  isRowSelectable,
  sortDescriptor,
  onSortChange,
  sortHref,
  onRowAction,
  maxHeight,
  cards,
  keyboardNavigationBehavior = 'tab',
  density,
  fit = 'scroll',
  cardsBy = 'window',
  className,
}: DataTableProps<T>) {
  // One array per `groups`: a new one each render would look like new rows (see `kept`).
  const rows = useMemo(
    () => (groups ? groups.flatMap((group) => group.rows) : rowsIn),
    [groups, rowsIn],
  );
  const frame = useRef<HTMLDivElement>(null);
  const headings = useId();
  const windowNarrow = useIsNarrow(cardsBy === 'window' ? cards : undefined);
  const frameNarrow = useFrameNarrow(frame, cards, cardsBy === 'frame');
  const narrow = cardsBy === 'frame' ? frameNarrow : windowNarrow;
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setClosed((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const [dropped, setDropped] = useState<ReadonlySet<string>>(() => new Set());
  // The widest each column has been, by id: a page of short values never narrows a column a longer
  // page widened, so the columns stop jumping as the person pages (audit S30). Kept while the same
  // columns stand at the same frame width.
  const widths = useRef(new Map<string, number>());
  const columnsKey = columns.map((column) => column.id).join('\n');
  const [widthsFor, setWidthsFor] = useState(columnsKey);
  if (widthsFor !== columnsKey) {
    setWidthsFor(columnsKey);
    widths.current.clear();
    setDropped(new Set());
  }
  // Measured after each render of this table and whenever React Aria redraws its rows (its collection
  // renders the cells a pass after this component), so the latest props are read through a ref.
  const measure = useRef(() => {});
  useLayoutEffect(() => {
    measure.current = () => {
      const box = frame.current;
      const scroller = box?.querySelector<HTMLElement>(
        '[data-slot="table-scroll-container"]',
      );
      const heads = box?.querySelectorAll<HTMLElement>('thead th');
      if (!scroller || !heads?.length) return;
      const shown = columns.filter((column) => !dropped.has(column.id));
      const offset = onSelectionChange ? 1 : 0;
      // React Aria draws the columns a pass later: a header row that is not yet these columns is not
      // measured, or a column already left out would make another one go too.
      if (heads.length !== shown.length + offset) return;
      shown.forEach((column, index) => {
        const head = heads[index + offset];
        if (!head || column.width || column.minWidth) return;
        const width = Math.max(
          head.offsetWidth,
          widths.current.get(column.id) ?? 0,
        );
        if (!width) return;
        widths.current.set(column.id, width);
        head.style.minWidth = `${width}px`;
      });
      if (fit !== 'drop' || scroller.scrollWidth <= scroller.clientWidth + 1)
        return;
      const next = nextToDrop(columns, dropped);
      if (next) setDropped(new Set([...dropped, next]));
    };
    measure.current();
  });
  // The box around the scroller: its fades and sticky header, a re-measure when rows are redrawn, and a
  // fresh start when its width changes (dropped columns may fit again, remembered widths may not).
  const [watchBox] = useState(() => (box: HTMLDivElement | null) => {
    if (!box) return;
    const stop = watchFrame(box);
    const redrawn = new MutationObserver(() => measure.current());
    redrawn.observe(box, { childList: true, subtree: true });
    let width = box.clientWidth;
    const sizes = new ResizeObserver(() => {
      if (Math.abs(box.clientWidth - width) < 1) return;
      width = box.clientWidth;
      widths.current.clear();
      for (const head of box.querySelectorAll<HTMLElement>('thead th'))
        head.style.minWidth = '';
      setDropped(new Set());
    });
    sizes.observe(box);
    return () => {
      stop();
      redrawn.disconnect();
      sizes.disconnect();
    };
  });
  const rescue = useFocusRescue(frame);
  // A field's caret keys depend on the direction (see isAtEdge); the frame states it.
  const { direction } = useLocale();
  // The last rows drawn stay while the next ones load: the pager keeps its focus, the height holds.
  const [kept, setKept] = useState(rows);
  if (rows !== undefined && rows !== kept) setKept(rows);
  // Kept rows stand in only while the next ones load; a failed new question never shows old answers.
  const list = rows ?? (status === 'loading' ? (kept ?? []) : []);
  const back =
    pagination && status === 'ready' && rows?.length === 0
      ? stepBack(pagination)
      : undefined;
  const goBack = useEffectEvent(() => back?.());
  useEffect(() => {
    if (back) goBack();
  }, [Boolean(back), pagination?.page ?? 0]);
  if (!list.length && status === 'error')
    return errorState ?? <ErrorState onRetry={onRetry} />;
  if (!list.length && status === 'loading') {
    const size = pagination?.pageSize ?? 5;
    return narrow ? (
      <SkeletonRows rows={Math.min(size, 10)} />
    ) : (
      <TableSkeleton rows={Math.min(size, 20)} columns={columns.length} />
    );
  }
  const isBusy = isRefreshing || status === 'loading';
  const selectable = onSelectionChange !== undefined;
  // The rows drawn: select-all and «this page is chosen» leave a closed group's rows alone.
  const drawn = groups
    ? groups.flatMap((group) => (closed.has(group.id) ? [] : group.rows))
    : list;
  const pageIds = drawn.map(getRowId);
  const choosable = pageIds.filter(
    (_, index) => isRowSelectable?.(drawn[index]!) !== false,
  );
  const chosenCount =
    selectedKeys === 'all' ? Infinity : (selectedKeys?.size ?? 0);
  const isFull = maxSelected !== undefined && chosenCount >= maxSelected;
  const top =
    status === 'error' || selectable ? (
      <>
        {status === 'error' ? <StaleNotice onRetry={onRetry} /> : null}
        {selectable ? (
          <SelectionNote
            selection={selectedKeys}
            total={pagination?.total}
            isPageChosen={
              choosable.length > 0 &&
              choosable.every((id) => isChosen(selectedKeys, id))
            }
            pageCount={choosable.length}
            maxSelected={maxSelected}
            onSelectAllMatching={onSelectAllMatching}
            onClear={() => onSelectionChange(new Set())}
          />
        ) : null}
      </>
    ) : null;
  const emptyView = onClearFilters ? (
    (noResults ?? <NoResults onClearFilters={onClearFilters} />)
  ) : (
    <EmptyView
      empty={empty}
      emptyTitle={emptyTitle}
      emptyIcon={emptyIcon}
      emptyAction={emptyAction}
    />
  );
  if (narrow) {
    return (
      <div
        ref={frame}
        {...rescue}
        dir={direction}
        data-slot="data-list"
        data-density={density}
        className={['flex flex-col gap-3', className].filter(Boolean).join(' ')}
      >
        {top}
        <div className="relative">
          <Announcer isFailed={status === 'error' && !isBusy} />
          {isBusy ? <BusyLine /> : null}
          {list.length && groups ? (
            <div className="flex flex-col gap-5">
              {/* One select-all for every open group: a group's list has none of its own. */}
              {selectable ? (
                <SelectAll
                  total={choosable.length}
                  chosen={
                    choosable.filter((id) => isChosen(selectedKeys, id)).length
                  }
                  onChange={(isSelected) =>
                    onSelectionChange(
                      mergePage(
                        selectedKeys,
                        pageIds,
                        new Set(isSelected ? choosable : []),
                        maxSelected,
                      ),
                    )
                  }
                />
              ) : null}
              {groups.map((group, index) => {
                const isOpen = !closed.has(group.id);
                const facts = columns.filter(
                  (column) => group.cells?.[column.id] !== undefined,
                );
                return (
                  <section key={group.id} className="flex flex-col gap-2">
                    <h3 id={`${headings}-${index}`} className="px-1">
                      <GroupToggle
                        label={group.label}
                        count={group.rows.length}
                        isOpen={isOpen}
                        onToggle={() => toggle(group.id)}
                      />
                    </h3>
                    {facts.length ? (
                      <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1 text-sm">
                        {facts.map((column) => (
                          <div
                            key={column.id}
                            className="flex items-center gap-1.5"
                          >
                            <dt className="text-muted">{column.header}</dt>
                            <dd className="shrink-0">
                              <DirCell dir={column.dir}>
                                {group.cells?.[column.id]}
                              </DirCell>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                    {isOpen && group.rows.length ? (
                      <DataCards
                        ariaLabel={ariaLabel}
                        labelledBy={`${headings}-${index}`}
                        columns={columns}
                        rows={group.rows}
                        getRowId={getRowId}
                        isBusy={isBusy}
                        selectedKeys={selectedKeys}
                        onSelectionChange={onSelectionChange}
                        maxSelected={maxSelected}
                        isRowSelectable={isRowSelectable}
                        onRowAction={onRowAction}
                      />
                    ) : null}
                  </section>
                );
              })}
            </div>
          ) : list.length ? (
            <DataCards
              ariaLabel={ariaLabel}
              columns={columns}
              rows={list}
              getRowId={getRowId}
              isBusy={isBusy}
              selectedKeys={selectedKeys}
              onSelectionChange={onSelectionChange}
              maxSelected={maxSelected}
              isRowSelectable={isRowSelectable}
              onRowAction={onRowAction}
            />
          ) : (
            emptyView
          )}
        </div>
        {pagination && hasPagination(pagination) ? (
          <TablePagination
            pagination={pagination}
            rowCount={list.length}
            className="mt-1"
          />
        ) : null}
      </div>
    );
  }
  type Item = { key: string; row?: T; group?: DataGroup<T> };
  const items: Item[] = groups
    ? groups.flatMap((group) => [
        { key: GROUP_KEY + group.id, group },
        ...(closed.has(group.id)
          ? []
          : group.rows.map((row) => ({ key: getRowId(row), row }))),
      ])
    : list.map((row, index) => ({ key: pageIds[index]!, row }));
  const groupKeys = groups ? groups.map((group) => GROUP_KEY + group.id) : [];
  const shownColumns = dropped.size
    ? columns.filter((column) => !dropped.has(column.id))
    : columns;
  // The row's actions close the table and stay in view while the other columns scroll under them: a
  // table wider than its frame never hides what a row can do.
  const pinned = columns.at(-1)?.isActions ? columns.at(-1)!.id : undefined;
  const sizeOf = (column: DataColumn<T>) =>
    column.width || column.minWidth
      ? { width: column.width, minWidth: column.minWidth ?? column.width }
      : undefined;
  const cellClass = (column: DataColumn<T>) =>
    [
      column.align === 'end' && 'text-end',
      column.id === pinned && 'nasim-pinned-end',
      column.className,
    ]
      .filter(Boolean)
      .join(' ');
  // A row that cannot be chosen, and while the cap is reached every row not chosen yet; heading rows.
  const locked = [
    ...pageIds.filter(
      (id) =>
        !choosable.includes(id) || (isFull && !isChosen(selectedKeys, id)),
    ),
    ...groupKeys,
  ];
  // The group's name and button sit in the row header's column (the first, if none is marked).
  const labelColumn = (
    shownColumns.find((column) => column.isRowHeader) ?? shownColumns[0]
  )?.id;
  // React Aria answers "all" for select all and knows only this page: rows of other pages are kept.
  const select = (keys: Selection) =>
    onSelectionChange?.(
      mergePage(
        selectedKeys,
        pageIds,
        new Set(keys === 'all' ? choosable : [...keys].map(String)),
        maxSelected,
      ),
    );
  const grid = (
    <Table
      aria-busy={isBusy || undefined}
      className="relative w-full"
      // Only arrow navigation moves the focus out of a cell's control; in "tab" mode nothing to guard.
      onKeyDownCapture={
        keyboardNavigationBehavior === 'arrow' ? guardCellKeys : undefined
      }
    >
      <Announcer isFailed={status === 'error' && !isBusy} />
      {isBusy ? <BusyLine /> : null}
      <div
        ref={watchBox}
        data-slot="scroll-edges"
        data-tall={maxHeight ? '' : undefined}
      >
        <Table.ScrollContainer
          style={maxHeight ? { maxHeight } : undefined}
          className={maxHeight ? 'scroll-pt-12 overflow-y-auto' : undefined}
        >
          <Table.Content
            aria-label={ariaLabel}
            keyboardNavigationBehavior={keyboardNavigationBehavior}
            className="min-w-full [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap"
            selectionMode={selectable ? 'multiple' : 'none'}
            selectedKeys={selectedKeys}
            disabledKeys={locked}
            disabledBehavior="selection"
            onSelectionChange={select}
            onRowAction={
              onRowAction || groups
                ? (key) => {
                    const id = String(key);
                    // A press on a heading row opens or closes it.
                    if (groupKeys.includes(id))
                      toggle(id.slice(GROUP_KEY.length));
                    else onRowAction?.(id);
                  }
                : undefined
            }
            sortDescriptor={sortDescriptor}
            onSortChange={(next) => {
              // A press on the header around a sort link (or Enter on the header) follows the link.
              if (sortHref)
                frame.current
                  ?.querySelector<HTMLElement>(
                    `[data-sort-link="${CSS.escape(String(next.column))}"]`,
                  )
                  ?.click();
              else
                onSortChange?.({
                  column: String(next.column),
                  direction: next.direction,
                });
            }}
          >
            <Table.Header
              className={maxHeight ? 'sticky top-0 z-10' : undefined}
            >
              {selectable ? (
                <Table.Column id={SELECT_COLUMN} className="w-11 pe-0">
                  <Checkbox aria-label={t.table.selectAll} slot="selection">
                    <Checkbox.Content>
                      <Checkbox.Control>
                        <Checkbox.Indicator />
                      </Checkbox.Control>
                    </Checkbox.Content>
                  </Checkbox>
                </Table.Column>
              ) : null}
              {shownColumns.map((column) => (
                <Table.Column
                  key={column.id}
                  id={column.id}
                  // React Aria refuses a table with no row header: the first column names the row then.
                  isRowHeader={column.isRowHeader || column.id === labelColumn}
                  allowsSorting={column.allowsSorting}
                  textValue={
                    column.textValue ??
                    (typeof column.header === 'string'
                      ? column.header
                      : undefined)
                  }
                  className={cellClass(column)}
                  style={sizeOf(column)}
                >
                  {column.allowsSorting
                    ? ({ sortDirection }) => (
                        <Table.SortableColumnHeader
                          sortDirection={sortDirection}
                          className={
                            column.align === 'end'
                              ? 'justify-end gap-1'
                              : 'gap-1'
                          }
                        >
                          {sortHref ? (
                            <Link
                              href={sortHref(column.id)}
                              data-sort-link={column.id}
                              // HeroUI rings the header cell, but the focus is on this link: it rings itself.
                              className="rounded-md text-inherit no-underline outline-none data-[focus-visible]:shadow-[inset_0_0_0_2px_var(--focus)]"
                            >
                              {column.header}
                            </Link>
                          ) : (
                            column.header
                          )}
                        </Table.SortableColumnHeader>
                      )
                    : column.header}
                </Table.Column>
              ))}
            </Table.Header>
            {/* React Aria keeps a row it drew for the same item: a column that changes must redraw them. */}
            <Table.Body
              items={items}
              dependencies={[
                shownColumns,
                selectable,
                Boolean(onRowAction),
                closed,
                groups,
              ]}
              renderEmptyState={() => emptyView}
            >
              {(item) =>
                item.group ? (
                  <Table.Row
                    id={item.key}
                    className="nasim-group-row cursor-pointer"
                  >
                    {selectable ? <Table.Cell className="pe-0" /> : null}
                    {shownColumns.map((column) => (
                      <Table.Cell key={column.id} className={cellClass(column)}>
                        <OwnPress
                          isTabStop={keyboardNavigationBehavior === 'tab'}
                        >
                          {column.id === labelColumn ? (
                            <GroupToggle
                              label={item.group!.label}
                              count={item.group!.rows.length}
                              isOpen={!closed.has(item.group!.id)}
                              onToggle={() => toggle(item.group!.id)}
                            />
                          ) : (
                            <DirCell dir={column.dir}>
                              {item.group!.cells?.[column.id]}
                            </DirCell>
                          )}
                        </OwnPress>
                      </Table.Cell>
                    ))}
                  </Table.Row>
                ) : (
                  <Table.Row
                    id={item.key}
                    className={onRowAction ? 'cursor-pointer' : undefined}
                  >
                    {selectable ? (
                      <Table.Cell className="pe-0">
                        <Checkbox
                          aria-label={t.table.selectRow}
                          slot="selection"
                          variant="secondary"
                        >
                          <Checkbox.Content>
                            <Checkbox.Control>
                              <Checkbox.Indicator />
                            </Checkbox.Control>
                          </Checkbox.Content>
                        </Checkbox>
                      </Table.Cell>
                    ) : null}
                    {shownColumns.map((column) => (
                      <Table.Cell
                        key={column.id}
                        className={[
                          cellClass(column),
                          // A group's rows sit under its name, past its chevron.
                          groups && column.id === labelColumn ? 'ps-13' : '',
                        ].join(' ')}
                      >
                        <OwnPress
                          isTabStop={keyboardNavigationBehavior === 'tab'}
                        >
                          <DirCell dir={column.dir}>
                            {column.cell(item.row!)}
                          </DirCell>
                        </OwnPress>
                      </Table.Cell>
                    ))}
                  </Table.Row>
                )
              }
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </div>
      {pagination && hasPagination(pagination) ? (
        <Table.Footer>
          <TablePagination pagination={pagination} rowCount={list.length} />
        </Table.Footer>
      ) : null}
    </Table>
  );
  // Always the same frame, so the live region inside the table is never remounted when a notice comes.
  return (
    <div
      ref={frame}
      {...rescue}
      dir={direction}
      data-slot="data-list"
      data-density={density}
      className={['flex flex-col gap-3', className].filter(Boolean).join(' ')}
    >
      {top}
      {grid}
    </div>
  );
}
