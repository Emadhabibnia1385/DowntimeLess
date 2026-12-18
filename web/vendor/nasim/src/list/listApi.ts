'use client';

import { useEffect, useRef, useState } from 'react';
import type { SortDescriptor } from '../composites/DataTable';
import type { DataPagination } from '../composites/TablePagination';
import {
  changeList,
  isListFiltered,
  type ListChange,
  type ListOptions,
  type ListParams,
} from './listParams';

/** What the list knows after its request: the total, a page count, or the next cursor. */
export type ListMeta =
  | { total: number }
  | { pageCount: number }
  /** A cursor list: the next cursor, and whether the next page is being fetched. */
  | { next: string | null | undefined; isFetching?: boolean };

/**
 * A store writes a change onto the params it holds now, not the ones a render saw: two changes in one
 * tick (the search cleared, then the filters) both land. `replace` for typing.
 */
export type ListCommit = (
  update: (current: ListParams) => ListParams,
  mode: 'push' | 'replace',
) => void;

export type ListSearchOptions = {
  /**
   * How long the search waits after the last letter before it changes `params.q`, in ms; `0` for none.
   * @default 300
   */
  searchDelay?: number;
};

export type ListState = {
  /** What a data hook needs: `useUsers(list.params)`, and the key of its cache. */
  params: ListParams;
  /**
   * False only while a hydrating `useListUrlState` without `initial` still shows the server's
   * defaults: pass it as a query's `enabled` so the defaults are not fetched before the address.
   */
  isReady: boolean;
  /** A search or a filter narrows the list. */
  isFiltered: boolean;
  /** Any change at once, with the reset rule applied (a narrower list starts on page 1). */
  change: (change: ListChange) => void;
  /** The search committed now, without the wait. */
  setQuery: (q: string) => void;
  /** One filter's values; `[]` turns it off. */
  setFilter: (id: string, values: readonly string[]) => void;
  /** Every filter off; the search stays. */
  clearFilters: () => void;
  /** The search and every filter off: what «پاک کردن فیلترها» under an empty list does. */
  clearAll: () => void;
  /** A new order, from page 1. */
  setSort: (sort: SortDescriptor) => void;
  /** Another page; the rest stays. */
  setPage: (page: number) => void;
  /** Rows per page, from page 1. */
  setPageSize: (size: number) => void;
  /** A cursor list follows the next cursor. */
  next: (cursor: string | null | undefined) => void;
  /** A cursor list goes back one page, with no request of its own for the cursor. */
  previous: () => void;
  /**
   * For `ListToolbar.Search` or `SearchBox`: the box shows each letter at once, `params.q` follows
   * after `searchDelay`, and Enter (`onSubmit`) or clearing the box commits at once.
   */
  searchProps: {
    value: string;
    onChange: (value: string) => void;
    onSubmit: (value: string) => void;
  };
  /** For `ListToolbar.Sort`. */
  sortProps: {
    value: SortDescriptor | undefined;
    onChange: (value: SortDescriptor) => void;
  };
  /** For a group of `ListToolbar.Filters`: `{ id, label, options, ...list.filterProps(id) }`. */
  filterProps: (id: string) => {
    value: readonly string[];
    onChange: (values: string[]) => void;
  };
  /** One value of a filter, for `ListToolbar.Tabs` or `FilterChips`; `all` is the tab that is none. */
  choiceProps: (
    id: string,
    all?: string,
  ) => { value: string; onChange: (value: string) => void };
  /** Spread into `DataTable`. */
  tableProps: {
    sortDescriptor: SortDescriptor | undefined;
    onSortChange: (sort: SortDescriptor) => void;
    onClearFilters: (() => void) | undefined;
  };
  /** `DataTable`'s `pagination`, from what the request answered. */
  paginationProps: (meta: ListMeta) => DataPagination;
};

const DEFAULT_SEARCH_DELAY = 300;

const noFilters = (params: ListParams) =>
  Object.fromEntries(Object.keys(params.filters).map((id) => [id, []]));

// One place for every change a list screen makes, whichever store holds the params.
export function useListApi(
  params: ListParams,
  commit: ListCommit,
  options: ListOptions & ListSearchOptions,
  isReady = true,
): ListState {
  const delay = options.searchDelay ?? DEFAULT_SEARCH_DELAY;
  // What the box shows while the search waits for the person to pause.
  const [draft, setDraft] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (
    next: ListChange | ((current: ListParams) => ListChange),
    mode: 'push' | 'replace' = 'push',
  ) =>
    commit(
      (current) =>
        changeList(
          current,
          typeof next === 'function' ? next(current) : next,
          options,
        ),
      mode,
    );
  const setQuery = (q: string) => {
    clearTimeout(timer.current);
    setDraft(undefined);
    change({ q }, 'replace');
  };
  const typeQuery = (q: string) => {
    clearTimeout(timer.current);
    if (delay <= 0 || q === '') {
      setQuery(q);
      return;
    }
    setDraft(q);
    timer.current = setTimeout(() => setQuery(q), delay);
  };
  const setFilter = (id: string, values: readonly string[]) =>
    change({ filters: { [id]: values } });
  const setSort = (sort: SortDescriptor) => change({ sort });
  const setPage = (page: number) => change({ page });
  const setPageSize = (size: number) => change({ size });
  const isFiltered = isListFiltered(params);
  const clearAll = () => {
    clearTimeout(timer.current);
    setDraft(undefined);
    change((current) => ({ q: '', filters: noFilters(current) }));
  };
  const previous = () =>
    change((current) => ({ cursors: current.cursors.slice(0, -1) }));
  const next = (cursor: string | null | undefined) => {
    if (cursor)
      change((current) => ({ cursors: [...current.cursors, cursor] }));
  };
  return {
    params,
    isReady,
    isFiltered,
    change: (next) => change(next),
    setQuery,
    setFilter,
    clearFilters: () => change((current) => ({ filters: noFilters(current) })),
    clearAll,
    setSort,
    setPage,
    setPageSize,
    next,
    previous,
    searchProps: {
      value: draft ?? params.q,
      onChange: typeQuery,
      onSubmit: setQuery,
    },
    sortProps: { value: params.sort, onChange: setSort },
    filterProps: (id) => ({
      value: params.filters[id] ?? [],
      onChange: (values) => setFilter(id, values),
    }),
    choiceProps: (id, all = 'all') => ({
      value: params.filters[id]?.[0] ?? all,
      onChange: (value) => setFilter(id, value === all ? [] : [value]),
    }),
    tableProps: {
      sortDescriptor: params.sort,
      onSortChange: setSort,
      onClearFilters: isFiltered ? clearAll : undefined,
    },
    paginationProps: (meta) => {
      if ('next' in meta)
        return {
          page: params.page,
          hasNext: Boolean(meta.next),
          isFetching: meta.isFetching,
          onNext: () => next(meta.next),
          onPrevious: previous,
        };
      if ('pageCount' in meta)
        return {
          page: params.page,
          pageCount: meta.pageCount,
          onPageChange: setPage,
        };
      return {
        page: params.page,
        total: meta.total,
        pageSize: params.size,
        pageSizes: options.pageSizes,
        onPageChange: setPage,
        onPageSizeChange: options.pageSizes ? setPageSize : undefined,
      };
    },
  };
}
