'use client';

import { type ReactNode, useState } from 'react';
import { tv } from 'tailwind-variants';
import type { ListState } from '../list/listApi';
import { formatNumber, t } from '../strings';
import { ActionBar } from './ActionBar';
import { type DataColumn, DataTable } from './DataTable';
import { ListToolbar, type ListToolbarTabsProps } from './ListToolbar';
import { type ListPageFigure, ListPageSummary } from './listPageSummary';
import type { FilterGroup } from './ToolbarFilters';

export type { ListPageFigure } from './listPageSummary';

type WithoutState<G> = G extends unknown
  ? Omit<G, 'value' | 'onChange'>
  : never;

/** A filter group as `ListToolbar.Filters` takes it, without `value` and `onChange`: the list state gives those. */
export type ListPageFilter = WithoutState<FilterGroup>;

/** What `bulk` is handed: the chosen ids, across pages, and the way to clear them. */
export type ListPageSelection = {
  ids: string[];
  clear: () => void;
};

export type ListPageProps<T> = {
  /** The list's state: `useListUrlState`, `useListState`, or the one `useLocalList` reads. */
  list: ListState;
  /** One list drives the table, the phone's cards and the sort menu (its `allowsSorting` columns). */
  columns: readonly DataColumn<T>[];
  /** The page's rows; `undefined` while the first request runs. */
  rows: readonly T[] | undefined;
  /** By default the row's `id`. */
  getRowId?: (row: T) => string;
  /** How many rows match, across the pages: with it the standard pager, and the filters' «نمایش ۲۴ نتیجه». */
  total?: number;
  /** The request has no answer yet (TanStack's own name, so `{...query}` fits). By default `rows === undefined`. */
  isPending?: boolean;
  /** The request failed: the error state with a retry, or the rows kept under a notice. */
  isError?: boolean;
  /** A request runs while rows are shown: they stay, marked busy. */
  isFetching?: boolean;
  /** Fetch again: the retry of the error state and, given, the toolbar's refresh button. */
  refetch?: () => void | Promise<unknown>;
  /** When the rows shown arrived (ms), said beside the refresh button. */
  dataUpdatedAt?: number;
  /** Names the table and the toolbar («کاربران»). */
  label?: string;
  /** The search box's name and placeholder; `false` for a list with no search. */
  search?: string | false;
  /** Status tabs over one filter (`tabsBy`); the tab of `id: "all"` is the one that is none. */
  tabs?: ListToolbarTabsProps['items'];
  /** The filter the tabs choose a value of. @default 'status' */
  tabsBy?: string;
  /** Names the tab list. @default «وضعیت» */
  tabsLabel?: string;
  /** The filters panel's groups; each is bound to the list state's filter of its `id`. */
  filters?: readonly ListPageFilter[];
  /** The page's own actions at the end of the toolbar: the primary one («کاربر تازه»). */
  actions?: ReactNode;
  /** More toolbar members before the actions: a `ListToolbar.Facet`, `ListToolbar.Columns`. */
  toolbar?: ReactNode;
  /** A quiet line of figures between the toolbar and the table, or a node of the screen's own. */
  summary?: readonly ListPageFigure[] | ReactNode;
  /** The bulk bar's actions (`ActionBar.Action`) for the chosen rows; given, the rows can be chosen. */
  bulk?: (selection: ListPageSelection) => ReactNode;
  /** At most this many rows are chosen together; a line says why the rest are locked. */
  maxSelected?: number;
  /** The bulk bar's count in words. @default «۳ مورد انتخاب شد» */
  chosenLabel?: (count: string) => string;
  /** A row's menu, usually a `RowActions`: a last column, the kebab on a card. */
  rowActions?: (row: T) => ReactNode;
  /** A press on a row, or Enter on it: the screen opens its detail (its own `SidePanel`). */
  onRowAction?: (id: string) => void;
  /** The empty list's heading, words, and next step; DataTable's own words by default. */
  emptyTitle?: string;
  empty?: ReactNode;
  emptyAction?: ReactNode;
  /** Replaces the error state, for a screen that words its own errors. */
  errorState?: ReactNode;
  /** Replaces «موردی پیدا نشد» with «پاک کردن فیلترها», shown when a search or a filter finds nothing. */
  noResults?: ReactNode;
  /** Below this breakpoint the rows are cards. @default 'md' */
  cards?: 'sm' | 'md';
  /** A table wider than its frame drops its least important columns. @default 'drop' */
  fit?: 'scroll' | 'drop';
  density?: 'comfortable' | 'compact';
  className?: string;
};

const listPage = tv({ base: 'flex min-w-0 flex-col gap-4' });

const ROW_MENU = '__row-menu';

const defaultId = (row: unknown) => String((row as { id: unknown }).id);

// What is chosen belongs to the search, filters, order and size it was chosen under; pages keep it.
const viewOf = ({ q, filters, sort, size }: ListState['params']) =>
  JSON.stringify([q, filters, sort, size]);

/**
 * A whole list screen: the toolbar, a summary line, the table with every state and its pager, the bulk
 * bar and the selection cap, all bound to one list state. The screen keeps its title, its detail panel
 * and its dialogs.
 */
export function ListPage<T>({
  list,
  columns,
  rows,
  getRowId = defaultId,
  total,
  isPending = rows === undefined,
  isError = false,
  isFetching = false,
  refetch,
  dataUpdatedAt,
  label = t.listPage.label,
  search = t.listPage.search(label),
  tabs,
  tabsBy = 'status',
  tabsLabel = t.listPage.tabs,
  filters,
  actions,
  toolbar,
  summary,
  bulk,
  maxSelected,
  chosenLabel = t.listPage.chosen,
  rowActions,
  onRowAction,
  emptyTitle,
  empty,
  emptyAction,
  errorState,
  noResults,
  cards = 'md',
  fit = 'drop',
  density,
  className,
}: ListPageProps<T>) {
  const view = viewOf(list.params);
  const [chosen, setChosen] = useState({ view, ids: new Set<string>() });
  const ids = chosen.view === view ? chosen.ids : new Set<string>();
  const clear = () => setChosen({ view, ids: new Set() });
  const shown = rowActions
    ? [
        ...columns,
        {
          id: ROW_MENU,
          header: t.listPage.rowActions,
          isActions: true,
          isRowMenu: true,
          cell: rowActions,
        } satisfies DataColumn<T>,
      ]
    : columns;
  const canSort = columns.some((column) => column.allowsSorting);
  const status = isError ? 'error' : isPending ? 'loading' : 'ready';
  // Latched, as DataTable keeps its rows: every new search or filter is a new query with no rows
  // yet, and the box a person is typing in must not turn off under them.
  const [hadRows, setHadRows] = useState(rows !== undefined);
  if (!hadRows && rows !== undefined) setHadRows(true);
  // The pager stays under the button just pressed while the next page loads (TanStack has no total
  // then): removed, it took the focus with it and the page jumped.
  const [lastTotal, setLastTotal] = useState(total);
  if (total !== undefined && total !== lastTotal) setLastTotal(total);
  const pagerTotal = total ?? (isPending || isFetching ? lastTotal : undefined);
  return (
    <div className={listPage({ className })}>
      {/* Off only until the first rows: after an error the search and filters may be what fixes it. */}
      <ListToolbar
        label={t.listPage.toolbar(label)}
        isDisabled={isPending && !hadRows && !isError}
      >
        {search === false ? null : (
          <ListToolbar.Search label={search} {...list.searchProps} />
        )}
        {tabs ? (
          <ListToolbar.Tabs
            label={tabsLabel}
            items={tabs}
            {...list.choiceProps(tabsBy)}
          />
        ) : null}
        {filters?.length ? (
          <ListToolbar.Filters
            onClearAll={list.clearFilters}
            resultCount={total}
            groups={filters.map(
              (group) =>
                ({ ...group, ...list.filterProps(group.id) }) as FilterGroup,
            )}
          />
        ) : null}
        {canSort ? (
          <ListToolbar.Sort columns={columns} {...list.sortProps} />
        ) : null}
        {toolbar}
        {refetch || actions ? (
          <ListToolbar.Actions>
            {refetch ? (
              <ListToolbar.Refresh
                onRefresh={refetch}
                isRefreshing={isFetching}
                updatedAt={dataUpdatedAt || undefined}
              />
            ) : null}
            {actions}
          </ListToolbar.Actions>
        ) : null}
      </ListToolbar>
      {Array.isArray(summary) ? (
        <ListPageSummary figures={summary as readonly ListPageFigure[]} />
      ) : (
        (summary as ReactNode)
      )}
      <DataTable
        ariaLabel={label}
        columns={shown}
        rows={rows}
        getRowId={getRowId}
        status={status}
        isRefreshing={isFetching && !isPending}
        onRetry={refetch ? () => void refetch() : undefined}
        {...list.tableProps}
        errorState={errorState}
        noResults={noResults}
        empty={empty}
        emptyTitle={emptyTitle}
        emptyAction={emptyAction}
        pagination={
          pagerTotal === undefined
            ? undefined
            : list.paginationProps({ total: pagerTotal })
        }
        onRowAction={onRowAction}
        selectedKeys={bulk ? ids : undefined}
        onSelectionChange={
          bulk ? (keys) => setChosen({ view, ids: keys }) : undefined
        }
        maxSelected={bulk ? maxSelected : undefined}
        cards={cards}
        fit={fit}
        density={density}
      />
      {bulk ? (
        <ActionBar
          count={ids.size}
          label={chosenLabel(formatNumber(ids.size))}
          onClear={clear}
          showLabels
        >
          {bulk({ ids: [...ids], clear })}
        </ActionBar>
      ) : null}
    </div>
  );
}
