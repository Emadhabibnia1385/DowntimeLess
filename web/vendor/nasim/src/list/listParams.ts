// A list's search, filters, sort and page as plain data, and the address that holds them. No React
// and no 'use client': a Server Component reads its searchParams and builds its links with these.
import type { SortDescriptor } from '../composites/DataTable';

/** An address's search: a string («?page=2»), URLSearchParams, or a Server Component's `searchParams`. */
export type ListSearch =
  | string
  | URLSearchParams
  | Readonly<Record<string, string | readonly string[] | undefined>>;

export type ListOptions = {
  /** Rows per page when the address names none. Default 20. */
  pageSize?: number;
  /** The sizes a person may choose; any other `size` in an address is ignored. */
  pageSizes?: readonly number[];
  /** The order when the address names none. */
  sort?: SortDescriptor;
  /** The columns an address may sort by; another column in it is ignored. */
  sortable?: readonly string[];
  /** The list's filters by id, each with the values it accepts, or `null` for any value. */
  filters?: Readonly<Record<string, readonly string[] | null>>;
  /** `cursor`: the API pages with opaque cursors, newest first, and knows no page count. */
  paging?: 'pages' | 'cursor';
  /** Two lists on one page: `u` makes this one's names `u.q`, `u.page`. */
  prefix?: string;
};

export type ListParams = {
  /** The search, as committed (the box shows each letter before it is). */
  q: string;
  /** Every filter of `options.filters`, with no values when it is off. */
  filters: Readonly<Record<string, readonly string[]>>;
  /** The order, or none. */
  sort: SortDescriptor | undefined;
  /** From 1. A cursor list is on page `cursors.length + 1`. */
  page: number;
  /** Rows per page. */
  size: number;
  /** The cursor of the page shown; none on the first. */
  cursor: string | undefined;
  /** The cursors followed to get here, so «previous» needs no request. */
  cursors: readonly string[];
};

export type ListChange = {
  /** A new search: back to the first page when it differs. */
  q?: string;
  /** Merged into the filters: `{ server: [] }` turns one off and leaves the others. */
  filters?: Readonly<Record<string, readonly string[]>>;
  /** A new order: back to the first page when it differs. */
  sort?: SortDescriptor;
  /** Another page; ignored when the same change narrows the list. */
  page?: number;
  /** Rows per page: back to the first page when it differs. */
  size?: number;
  /** A cursor list's trail: one more to go forward, one fewer to go back. */
  cursors?: readonly string[];
};

const DEFAULT_SIZE = 20;
const MAX_SIZE = 200;
const MAX_QUERY = 200;
const MAX_CURSOR = 512;
const MAX_CURSORS = 100;
const PAGE = /^[1-9]\d{0,6}$/;
const SORT = /^(-?)([\w.:-]{1,64})$/;

function toSearchParams(search: ListSearch): URLSearchParams {
  if (typeof search === 'string' || search instanceof URLSearchParams)
    return new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const [name, value] of Object.entries(search)) {
    if (value === undefined) continue;
    for (const one of typeof value === 'string' ? [value] : value)
      out.append(name, one);
  }
  return out;
}

const nameOf = (options: ListOptions, name: string) =>
  options.prefix ? `${options.prefix}.${name}` : name;

const defaultSize = (options: ListOptions) =>
  options.pageSize ?? options.pageSizes?.[0] ?? DEFAULT_SIZE;

function sizeFrom(value: string | null, options: ListOptions): number {
  const size = value !== null && PAGE.test(value) ? Number(value) : NaN;
  const allowed = options.pageSizes
    ? options.pageSizes.includes(size)
    : size <= MAX_SIZE;
  return allowed ? size : defaultSize(options);
}

function sortFrom(
  value: string | null,
  options: ListOptions,
): SortDescriptor | undefined {
  const match = value === null ? null : SORT.exec(value);
  if (!match || (options.sortable && !options.sortable.includes(match[2]!)))
    return options.sort;
  return {
    column: match[2]!,
    direction: match[1] ? 'descending' : 'ascending',
  };
}

const sortText = (sort: SortDescriptor) =>
  `${sort.direction === 'descending' ? '-' : ''}${sort.column}`;

const sameSort = (
  a: SortDescriptor | undefined,
  b: SortDescriptor | undefined,
) => a?.column === b?.column && a?.direction === b?.direction;

const sameValues = (a: readonly string[] = [], b: readonly string[] = []) =>
  a.length === b.length && a.every((value) => b.includes(value));

/** The list an address describes; what is unknown or invalid in it falls back to the defaults. */
export function parseListParams(
  search: ListSearch,
  options: ListOptions = {},
): ListParams {
  const params = toSearchParams(search);
  const get = (name: string) => params.get(nameOf(options, name));
  const filters: Record<string, readonly string[]> = {};
  for (const [id, allowed] of Object.entries(options.filters ?? {})) {
    const values = params
      .getAll(nameOf(options, id))
      .filter((value) => value !== '' && (!allowed || allowed.includes(value)));
    filters[id] = [...new Set(values)];
  }
  const cursors =
    options.paging === 'cursor'
      ? params
          .getAll(nameOf(options, 'cursor'))
          .filter((value) => value !== '' && value.length <= MAX_CURSOR)
          .slice(0, MAX_CURSORS)
      : [];
  const page = get('page');
  return {
    q: (get('q') ?? '').slice(0, MAX_QUERY),
    filters,
    sort: sortFrom(get('sort'), options),
    page:
      options.paging === 'cursor'
        ? cursors.length + 1
        : page !== null && PAGE.test(page)
          ? Number(page)
          : 1,
    size: sizeFrom(get('size'), options),
    cursor: cursors.at(-1),
    cursors,
  };
}

/** A change applied the one way every list does it: a narrower or reordered list starts on page 1. */
export function changeList(
  params: ListParams,
  change: ListChange,
  options: ListOptions = {},
): ListParams {
  const filters = change.filters
    ? { ...params.filters, ...change.filters }
    : params.filters;
  const narrowed =
    (change.q !== undefined && change.q !== params.q) ||
    Object.keys(filters).some(
      (id) => !sameValues(filters[id], params.filters[id]),
    ) ||
    (change.sort !== undefined && !sameSort(change.sort, params.sort)) ||
    (change.size !== undefined && change.size !== params.size);
  const cursors = narrowed ? [] : (change.cursors ?? params.cursors);
  return {
    q: change.q ?? params.q,
    filters,
    sort: change.sort ?? params.sort,
    size: change.size ?? params.size,
    page:
      options.paging === 'cursor'
        ? cursors.length + 1
        : narrowed
          ? 1
          : Math.max(1, Math.floor(change.page ?? params.page)),
    cursor: cursors.at(-1),
    cursors,
  };
}

/**
 * The address's search for these params, without a leading «?». Defaults are left out; with `base`,
 * the params that are not this list's own (another list's, a tab's) are kept as they were.
 */
export function listSearch(
  params: ListParams,
  options: ListOptions = {},
  base: ListSearch = '',
): string {
  const out = toSearchParams(base);
  const own = [
    'q',
    'sort',
    'page',
    'size',
    'cursor',
    ...Object.keys(params.filters),
  ];
  for (const name of own) out.delete(nameOf(options, name));
  const set = (name: string, value: string) =>
    out.append(nameOf(options, name), value);
  if (params.q !== '') set('q', params.q);
  for (const [id, values] of Object.entries(params.filters))
    for (const value of values) set(id, value);
  if (params.sort && !sameSort(params.sort, options.sort))
    set('sort', sortText(params.sort));
  if (options.paging === 'cursor')
    for (const cursor of params.cursors) set('cursor', cursor);
  else if (params.page > 1) set('page', String(params.page));
  if (params.size !== defaultSize(options)) set('size', String(params.size));
  return out.toString();
}

/**
 * The link to this list with one change («the next page», «sorted by amount», «this filter off»):
 * `?page=3`, or `pathname` with its search, or `pathname` alone when nothing is left.
 */
export function listHref(
  current: ListSearch,
  change: ListChange,
  options: ListOptions = {},
  pathname = '',
): string {
  const next = changeList(parseListParams(current, options), change, options);
  const search = listSearch(next, options, current);
  return search ? `${pathname}?${search}` : pathname || '?';
}

/** A header pressed: the same column flips, another starts ascending (as React Aria does). */
export function toggleSort(
  current: SortDescriptor | undefined,
  column: string,
): SortDescriptor {
  return {
    column,
    direction:
      current?.column === column && current.direction === 'ascending'
        ? 'descending'
        : 'ascending',
  };
}

/** A search or a filter narrows the list: an empty result then says «موردی پیدا نشد». */
export function isListFiltered(params: ListParams): boolean {
  return (
    params.q.trim() !== '' ||
    Object.values(params.filters).some((values) => values.length > 0)
  );
}
