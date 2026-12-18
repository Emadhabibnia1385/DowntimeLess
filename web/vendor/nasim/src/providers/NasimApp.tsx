'use client';

import type { ReactNode } from 'react';
import type { Palette } from '../palette';
import { NasimCore, type NasimNavigate } from './NasimProvider';
import { NasimStyle } from './NasimStyle';
import {
  type ColorScheme,
  type SiteThemeOptions,
  themeProps,
} from './themeMode';

/**
 * The theme, as one decision: a Telegram scheme to follow exists only for the Telegram theme, and a
 * default scheme and a storage key only for the website's.
 */
export type NasimAppTheme =
  | ({ theme?: 'site'; telegramScheme?: never } & SiteThemeOptions)
  | {
      theme: ColorScheme;
      telegramScheme?: never;
      defaultScheme?: never;
      storageKey?: never;
    }
  | {
      theme: 'telegram';
      /** Telegram's scheme as the app reads it (`WebApp.colorScheme`); none yet: the device's. */
      telegramScheme?: ColorScheme;
      defaultScheme?: never;
      storageKey?: never;
    };

export type NasimAppProps = NasimAppTheme & {
  children: ReactNode;
  /** The host router's push and replace: in-app links then navigate without a page load. Keep it stable. */
  navigate?: NasimNavigate;
  /** The address a link shows, for a router with a base path; may be a hook. Keep it stable. */
  useHref?: (href: string) => string;
  /** The host shows its own back button (Telegram's BackButton): pages draw no back arrow. */
  nativeBack?: boolean;
  /** The product's own colours. */
  palette?: Palette;
  /** The tenant's brand colour, `#rrggbb`. */
  accent?: string;
  /** The tenant's font id, a `data-font` rule in fonts.css. */
  font?: string;
  /** The locale, `fa-IR` unless passed; a left-to-right page passes its own (`en-US`). */
  locale?: string;
};

// Wrap the app once. The stylesheet is rendered in the tree, so in a client-only app it is there
// before the first paint; a Next app renders it on the server instead (`@nyxon/nasim/next`).
export function NasimApp({
  children,
  theme = 'site',
  telegramScheme,
  palette,
  accent,
  defaultScheme,
  storageKey,
  ...rest
}: NasimAppProps) {
  return (
    <NasimCore
      {...rest}
      {...themeProps(theme, { defaultScheme, storageKey })}
      telegramScheme={telegramScheme}
    >
      <NasimStyle palette={palette} accent={accent} />
      {children}
    </NasimCore>
  );
}
