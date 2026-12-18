'use client';

import { createContext, use } from 'react';

type NasimContextValue = {
  /** The host app shows its own back control (Telegram's BackButton), so pages draw no arrow. */
  nativeBack: boolean;
  /** Changes whenever the app moves to another address: what a layer that must not outlive a page watches. */
  route: string | number;
};

export const NasimContext = createContext<NasimContextValue>({
  nativeBack: false,
  route: 0,
});

/** True when the host provides back navigation: `PageHeader` then omits its in-page arrow. */
export function useNativeBack(): boolean {
  return use(NasimContext).nativeBack;
}

/** A value that changes on every navigation (the pathname in Next, a count elsewhere). */
export function useRoute(): string | number {
  return use(NasimContext).route;
}
