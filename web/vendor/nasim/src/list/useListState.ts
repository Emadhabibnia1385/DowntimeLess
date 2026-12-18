'use client';

import { useState } from 'react';
import { type ListSearchOptions, type ListState, useListApi } from './listApi';
import {
  type ListOptions,
  type ListSearch,
  parseListParams,
} from './listParams';

export type ListStateOptions = ListOptions &
  ListSearchOptions & {
    /** Where the list starts, as an address's search («page=2&status=active»). */
    initial?: ListSearch;
  };

/** A list's search, filters, sort and page in React state; `useListUrlState` keeps the same in the address. */
export function useListState(options: ListStateOptions = {}): ListState {
  const [params, setParams] = useState(() =>
    parseListParams(options.initial ?? '', options),
  );
  // An updater: each change is written onto the params as they are by then.
  return useListApi(params, (update) => setParams(update), options);
}
