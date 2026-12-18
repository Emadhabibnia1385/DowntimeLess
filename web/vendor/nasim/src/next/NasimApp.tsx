'use client';

import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useCallback } from 'react';
import type { NasimAppTheme } from '../providers/NasimApp';
import {
  NasimCore,
  type NasimNavigateOptions,
} from '../providers/NasimProvider';
import { themeProps } from '../providers/themeMode';

export type NasimNextAppProps = NasimAppTheme & {
  children: ReactNode;
  /** The host shows its own back button (Telegram's BackButton): pages draw no back arrow. */
  nativeBack?: boolean;
  /** The locale, `fa-IR` unless passed; a left-to-right page passes its own (`en-US`). */
  locale?: string;
};

// The provider for a Next app: links go through Next's router, and the pathname tells the shell a
// page changed. The palette, accent and font are NasimDocument's, rendered on the server, so their
// maths never reaches the browser.
export function NasimApp({
  children,
  theme = 'site',
  telegramScheme,
  nativeBack,
  defaultScheme,
  storageKey,
  locale,
}: NasimNextAppProps) {
  const router = useRouter();
  const pathname = usePathname();
  const navigate = useCallback(
    (href: string, options?: NasimNavigateOptions) =>
      options?.replace
        ? router.replace(href, { scroll: options.scroll })
        : router.push(href, { scroll: options?.scroll }),
    [router],
  );
  return (
    <NasimCore
      {...themeProps(theme, { defaultScheme, storageKey })}
      telegramScheme={telegramScheme}
      navigate={navigate}
      route={pathname}
      nativeBack={nativeBack}
      locale={locale}
    >
      {children}
    </NasimCore>
  );
}
