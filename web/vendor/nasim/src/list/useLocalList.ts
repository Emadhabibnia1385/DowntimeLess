'use client';

import { useDeferredValue, useMemo } from 'react';
import type { ListParams } from './listParams';
import { type LocalList, type LocalListOptions, localList } from './localList';

/** `localList` kept between renders: the gallery's and a small screen's list without comparators by hand. */
export function useLocalList<T>(
  rows: readonly T[],
  params: ListParams,
  options?: LocalListOptions<T>,
): LocalList<T> {
  // The list states keep `params` while nothing changes; callbacks declared outside the screen do too.
  const { searchText, filterValue, compare } = options ?? {};
  // A long list filtered in memory never holds up the letter just typed: React draws it after.
  const deferred = useDeferredValue(params);
  return useMemo(
    () => localList(rows, deferred, { searchText, filterValue, compare }),
    [rows, deferred, searchText, filterValue, compare],
  );
}
