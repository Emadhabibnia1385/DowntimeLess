// Pure: a Server Component may slice a small list with it too.
import type { ListParams } from './listParams';
import { inRange, readRange } from './range';

export type LocalListOptions<T> = {
  /** The words a search looks in; by default every string and number field of the row. */
  searchText?: (row: T) => string;
  /** The value(s) a filter compares; by default the row's field of the filter's id. */
  filterValue?: (row: T, id: string) => unknown;
  /** The order of two rows by a column; by default numbers by size, words in Persian order. */
  compare?: (a: T, b: T, column: string) => number;
};

export type LocalList<T> = {
  /** The rows of the page shown. */
  rows: T[];
  /** How many rows match, across the pages: `pagination.total`. */
  total: number;
  /** Every matching row, in order (for "select all matching" or an export). */
  matching: T[];
};

const collator = new Intl.Collator('fa', {
  numeric: true,
  sensitivity: 'base',
});

const field = (row: unknown, key: string): unknown =>
  (row as Record<string, unknown>)[key];

function compareValues(a: unknown, b: unknown) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a ?? ''), String(b ?? ''));
}

function defaultText(row: unknown) {
  return Object.values(row as Record<string, unknown>)
    .filter((value) => typeof value === 'string' || typeof value === 'number')
    .join(' ');
}

// Persian and Arabic forms of ی and ک, and case, never decide whether a row matches.
const fold = (text: string) =>
  text.toLocaleLowerCase('fa').replace(/ي/g, 'ی').replace(/ك/g, 'ک');

/** Search, filter, sort and slice rows that are all in memory, by the params of a list state. */
export function localList<T>(
  rows: readonly T[],
  params: ListParams,
  options: LocalListOptions<T> = {},
): LocalList<T> {
  const { searchText = defaultText, filterValue = field, compare } = options;
  const query = fold(params.q.trim());
  const active = Object.entries(params.filters).filter(
    ([, values]) => values.length > 0,
  );
  const matching = rows.filter((row) => {
    if (query && !fold(searchText(row)).includes(query)) return false;
    return active.every(([id, values]) => {
      const value = filterValue(row, id);
      const matches = (one: unknown) =>
        values.some((wanted) => {
          if (wanted === String(one)) return true;
          // A range filter's one value («1000..5000», «2026-01-01..»): the row's value is inside it.
          const range = readRange(wanted);
          return range !== null && inRange(one, range);
        });
      return Array.isArray(value) ? value.some(matches) : matches(value);
    });
  });
  const { sort } = params;
  if (sort) {
    const order = sort.direction === 'ascending' ? 1 : -1;
    matching.sort(
      (a, b) =>
        order *
        (compare
          ? compare(a, b, sort.column)
          : compareValues(field(a, sort.column), field(b, sort.column))),
    );
  }
  const start = (params.page - 1) * params.size;
  return {
    rows: matching.slice(start, start + params.size),
    total: matching.length,
    matching,
  };
}
