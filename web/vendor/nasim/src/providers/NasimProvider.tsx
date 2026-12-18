'use client';

import { I18nProvider, RouterProvider } from '@heroui/react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { NasimContext } from './NasimContext';
import { staysOnPage, throughLeaveGuard } from './leave';
import { isExternalHref } from './links';
import { installReactAriaStrings } from './reactAriaStrings';
import { ThemeProvider, type ThemeProviderProps } from './ThemeProvider';
import { ToastRegion } from './ToastRegion';

/** What a link can ask of the host router; Next's `push` and `replace` take both. */
export type NasimNavigateOptions = { replace?: boolean; scroll?: boolean };

/** Takes an in-app address (`/services?tab=a`) and moves there without a page load. */
export type NasimNavigate = (
  href: string,
  options?: NasimNavigateOptions,
) => void;

// Lets `routerOptions` on Link, LinkButton and menu items carry what the host router understands.
declare module 'react-aria-components' {
  interface RouterConfig {
    routerOptions: NasimNavigateOptions;
  }
}

// React Aria reads its string dictionary on first use, so this runs when the module loads.
installReactAriaStrings();

// The deprecated provider keeps the props it had; what came later is `NasimApp`'s.
export type NasimProviderProps = Omit<
  ThemeProviderProps,
  'children' | 'telegramScheme' | 'defaultScheme' | 'storageKey'
> & {
  children: ReactNode;
  /** The host router's push: in-app links then navigate without a page load. Keep it stable. */
  navigate?: NasimNavigate;
  /** The address a link shows (`href` attribute), for a router with a base path. Keep it stable. */
  useHref?: (href: string) => string;
  /** The host app provides back navigation (Telegram's BackButton): pages omit their back arrow. */
  nativeBack?: boolean;
};

export type NasimCoreProps = NasimProviderProps &
  Pick<
    ThemeProviderProps,
    'telegramScheme' | 'defaultScheme' | 'storageKey'
  > & {
    /** The router's own address (Next's pathname); without it, Nasim counts the moves it sees. */
    route?: string;
    /**
     * The locale React Aria moves and formats by; its direction decides which way the arrow keys and
     * the menus go. Persian (`fa-IR`) unless passed; a left-to-right page passes its own (`en-US`)
     * and sets `lang` and `dir` on `<html>` to match.
     */
    locale?: string;
  };

// A move Nasim does not make itself (Back, Forward) still counts as one.
function useMoves(navigate: NasimNavigate | undefined) {
  const [moves, setMoves] = useState(0);
  useEffect(() => {
    const moved = () => setMoves((count) => count + 1);
    window.addEventListener('popstate', moved);
    return () => window.removeEventListener('popstate', moved);
  }, []);
  const counted = useMemo(
    () =>
      navigate &&
      ((href: string, options?: NasimNavigateOptions) => {
        const go = () => {
          navigate(href, options);
          setMoves((count) => count + 1);
        };
        // A menu item's link comes here with no click: an unsaved form on screen asks first. A link to a
        // place in this page comes here too (React Aria hands every same-origin link to the router).
        if (staysOnPage(new URL(href, window.location.href))) go();
        else throughLeaveGuard(go);
      }),
    [navigate],
  );
  return { moves, navigate: counted };
}

// The one tree behind NasimApp and NasimProvider: locale and strings, links, theme, toast region.
export function NasimCore({
  children,
  navigate: hostNavigate,
  useHref: hostHref,
  nativeBack = false,
  route,
  locale = 'fa-IR',
  ...theme
}: NasimCoreProps) {
  const { moves, navigate } = useMoves(hostNavigate);
  const where = route ?? moves;
  const context = useMemo(
    () => ({ nativeBack, route: where }),
    [nativeBack, where],
  );
  // The host function runs for every link, so it may be a hook; an external address ignores it.
  const useHref = useMemo(
    () =>
      hostHref &&
      ((href: string) => {
        const shown = hostHref(href);
        return isExternalHref(href) ? href : shown;
      }),
    [hostHref],
  );
  const content = (
    <ThemeProvider {...theme}>
      <NasimContext value={context}>
        {children}
        <ToastRegion />
      </NasimContext>
    </ThemeProvider>
  );
  return (
    <I18nProvider locale={locale}>
      {navigate ? (
        <RouterProvider navigate={navigate} useHref={useHref}>
          {content}
        </RouterProvider>
      ) : (
        content
      )}
    </I18nProvider>
  );
}

/**
 * Wrap the app once: Persian locale and strings, links, theme, tenant accent, toast region.
 * @deprecated Use `NasimApp`, whose one `theme` prop replaces `defaultMode`, `persist`, `initialMode`
 * and `initialScheme`. This keeps working, with the same props and behaviour.
 */
export function NasimProvider(props: NasimProviderProps) {
  return <NasimCore {...props} />;
}
