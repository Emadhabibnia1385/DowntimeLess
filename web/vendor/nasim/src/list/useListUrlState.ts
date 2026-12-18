'use client';

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { type ListSearchOptions, type ListState, useListApi } from './listApi';
import {
  type ListOptions,
  type ListParams,
  type ListSearch,
  listSearch,
  parseListParams,
} from './listParams';

/** Hands an address to a router that must be told (React Router's `navigate`, Next's `router.push`). */
export type ListNavigate = (
  href: string,
  options: { replace: boolean },
) => void;

export type ListUrlStateOptions = ListOptions &
  ListSearchOptions & {
    /**
     * The address's search as the server saw it (a Next page's `searchParams`), so the first render in
     * the browser equals the server's. Without it a hydrating list renders the defaults, `isReady`
     * false, until it reads the address.
     */
    initial?: ListSearch;
    /** Without it the History API is used, which Next's App Router follows by itself. */
    navigate?: ListNavigate;
  };

// Every list on the page hears every write, so two lists with their own prefixes stay in step.
const CHANGED = 'nasim:list-url';

const readSearch = () => window.location.search.replace(/^\?/, '');

function hrefFor(search: string) {
  const { pathname, hash } = window.location;
  return `${pathname}${search ? `?${search}` : ''}${hash}`;
}

/**
 * The same list as `useListState`, kept in the address: reload, Back, Forward and a shared link
 * bring it back. Typing in the search replaces the history entry; a page, a filter or a sort is
 * an entry of its own.
 */
export function useListUrlState(options: ListUrlStateOptions = {}): ListState {
  const { initial, navigate } = options;
  const serverSearch = useMemo(
    () => listSearch(parseListParams(initial ?? '', options), options),
    // The server's answer is fixed for this render tree; a later prop is the address's job.
    [],
  );
  // What was asked of a router that writes the address later; a ref too, for a second change in
  // the same tick, which must build on the first.
  const [pending, setPending] = useState<{ from: string; search: string }>();
  const pendingRef = useRef(pending);
  const subscribe = useCallback((onChange: () => void) => {
    const onPop = () => {
      pendingRef.current = undefined;
      setPending(undefined);
      onChange();
    };
    // A router's own pushState (a link followed through NasimApp's router) fires no event;
    // the Navigation API says so where the browser has it. Next writes the address inside a commit,
    // where an update may not be scheduled, so the list reads it a moment later.
    const { navigation } = window as Window & { navigation?: EventTarget };
    const later = () => queueMicrotask(onChange);
    window.addEventListener('popstate', onPop);
    window.addEventListener(CHANGED, onChange);
    navigation?.addEventListener('currententrychange', later);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener(CHANGED, onChange);
      navigation?.removeEventListener('currententrychange', later);
    };
  }, []);
  // The server snapshot is read only while hydrating; a fresh mount reads the address at once.
  const hydrating = useRef(false);
  hydrating.current = false;
  const live = useSyncExternalStore(subscribe, readSearch, () => {
    hydrating.current = true;
    return serverSearch;
  });
  if (pending && pending.from !== live) {
    pendingRef.current = undefined;
    setPending(undefined);
  }
  const search = pending && pending.from === live ? pending.search : live;
  const params = useMemo(
    () => parseListParams(search, options),
    // Options are a screen's constants; the address is what changes.
    [search],
  );
  const commit = (
    update: (current: ListParams) => ListParams,
    mode: 'push' | 'replace',
  ) => {
    const address = readSearch();
    const base = pendingRef.current?.search ?? address;
    const written = listSearch(
      update(parseListParams(base, options)),
      options,
      base,
    );
    if (written === base) return;
    const href = hrefFor(written);
    if (navigate) {
      const next = { from: pendingRef.current?.from ?? live, search: written };
      pendingRef.current = next;
      setPending(next);
      navigate(href, { replace: mode === 'replace' });
      return;
    }
    window.history[mode === 'push' ? 'pushState' : 'replaceState'](
      window.history.state,
      '',
      href,
    );
    window.dispatchEvent(new Event(CHANGED));
  };
  return useListApi(
    params,
    commit,
    options,
    !(hydrating.current && initial === undefined),
  );
}
