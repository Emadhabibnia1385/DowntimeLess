# «نسیم» (Nasim) design system

Version 0.15.0 (see [CHANGELOG.md](./CHANGELOG.md)). Documentation: <https://nasim.nyxon.tech>.

Nasim is a React UI library for dashboards: tables, forms, dialogs, charts and an app shell on HeroUI 3
and React Aria, styled with Tailwind v4. It is right to left, light and dark, and takes a product's own
colours as a palette. It is Persian-first: its own words and its locale are fa-IR. A left-to-right
page is supported (`locale` on `NasimApp`, `dir` on `<html>`); the words a part draws by itself stay
Persian until a screen passes its own.

## Install

```sh
npm install @nyxon/nasim
```

npm 7 and later install the peers with it; pnpm and Yarn list them in the app: `react` and `react-dom`
19.2+, `tailwindcss` 4.3+, `@heroui/styles` 3.2.8, `react-aria-components` 1.22.1,
`@internationalized/string` 3.2.10+, `@internationalized/date` 3.12.4+, `react-hook-form` 7.81+ and
`zod` 4.6+. The last two are required even in an app without forms, because the forms are exported from
the main entry; a page that renders no form does not bundle them. React Aria must be one copy in the app (see [Setup](#setup) for why), so pin its set in the
app's `package.json`. `overrides` is npm's name; pnpm reads `pnpm.overrides`, Yarn `resolutions`:

```json
"overrides": {
  "react-aria": "3.53.1",
  "react-stately": "3.51.0",
  "react-aria-components": "1.22.1",
  "@internationalized/string": "3.2.10"
}
```

`npm ls react-aria-components @internationalized/string` must then show each once.

The stylesheet that imports Tailwind adds one line. It brings HeroUI's styles, Nasim's tokens and fonts
rules, and an `@source` for Nasim's files, which Tailwind would otherwise skip in `node_modules`. It works
with `@tailwindcss/postcss`, `@tailwindcss/vite` and Next's Turbopack (with PostCSS or the
`@tailwindcss/turbopack` loader):

```css
@import 'tailwindcss';
@import '@nyxon/nasim/styles.css';
```

The page is `<html lang="fa" dir="rtl">`, and the app loads the font: Nasim names Vazirmatn and never
downloads it (the `vazirmatn` package's `Vazirmatn[wght].woff2` through `next/font/local` or an
`@font-face`; see [Digits and fonts](#digits-and-fonts)). Then wrap the app once in `NasimApp`: in Next.js,
the root layout renders `NasimDocument` and `NasimApp` from `@nyxon/nasim/next` and nothing else (see
[The smallest setup](#the-smallest-setup)). The
package is compiled JavaScript with its `'use client'` directives, so Next needs no `transpilePackages`
and Vite needs no configuration. Code is MIT-licensed ([LICENSE](./LICENSE)). Credits: some icons are
adapted from Solar by 480 Design (CC BY 4.0) and from Lucide and Feather (ISC, MIT); see
[THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).

`@nyxon/nasim` is one set of building blocks for every NYXON dashboard (a web dashboard and a
Telegram Mini App first): Persian first, right to left, light and dark, with the Telegram safe areas
and a tenant accent. It is a thin layer over HeroUI 3.2.8 (React Aria Components + Tailwind v4),
written for the Next.js App Router. The demo page (see [Setup](#setup)) shows every piece in both
themes.

## Rules

1. Import from `@nyxon/nasim`. Only this package imports `@heroui/react` or `react-aria-components`
   (`tools/check.ts` enforces it); an app lists `@heroui/styles` for its stylesheet only (see Setup).
2. Nasim's own words (what a close button or a retry button says) live in `src/strings/`. Every
   screen passes its own copy to the components as props, from its own strings module. No Latin text
   in JSX and no literal `aria-label`, `placeholder`, `title` or `alt` in a screen.
3. Colours, radii and fonts come from tokens (`bg-surface`, `text-muted`, `border-border`,
   `bg-accent`, `rounded-field`). No hex values in feature code, and no `dark:` utilities: the
   tokens already switch with the theme.
4. Logical properties for layout (`ms-*`, `pe-*`, `text-start`, `inset-inline-*`). The exception is
   the safe-area insets, which are physical (a notch is on the left or the right of the screen, not
   at the start or the end): use `px-safe`, `px-page` or `pl-*`/`pr-*`, never `ps-*`/`pe-*`.
   Direction-bound icons get `rtl:rotate-180`. Technical values (ids, links, addresses) get
   `dir="ltr"` and `font-mono`.
5. One theme controller: the one in `NasimApp` (`NasimProvider` is the deprecated older way). Never call HeroUI's
   own `useTheme`.
6. Variants are written with `tv()` from `tailwind-variants`, never as long class strings in a
   screen.

## Setup

This section is the setup inside the NYXON workspace, where apps import Nasim's TypeScript source; an app
that installs it from npm follows [Install](#install) instead, and the parts below about the provider, the
server and the client hold for both.

In a Next.js App Router app (webpack, like the other NYXON apps). The workspace package exports TypeScript
source, so there is no build step, but the app compiles it:

```ts
// next.config.ts
const nextConfig: NextConfig = {
  transpilePackages: ['@nyxon/nasim'],
};
```

The app lists `@nyxon/nasim` (`workspace:*`), `@heroui/styles` (the same version as Nasim's, 3.2.8),
`tailwindcss` and `@tailwindcss/postcss` in its own `package.json`. `@heroui/styles` is there only
because a stylesheet `@import` is resolved from the app's own `node_modules`; the app never imports
`@heroui/react`.

The tree must hold one copy each of `react-aria`, `react-stately` and `react-aria-components`: HeroUI
reads its hooks from the first and Nasim's `I18nProvider` comes from the third, and every copy has its own
locale context, so with two the date picker's month and year button and its year list would ignore the
Persian locale. Bun installs a package once per peer set and lets the copies drift apart, so this
workspace pins them in the root `package.json` `overrides` to the set Nasim's own `react-aria-components`
pin brings (`react-aria` 3.53.1, `react-stately` 3.51.0, `react-aria-components` 1.22.1, the set HeroUI 3.2.7
and 3.2.8 ask for), and `@internationalized/string` 3.2.10 with them: Nasim answers React Aria's string lookup
through it on the server (see [Server and client](#server-and-client)), and the three ask for `^3.2.10`, so
without the pin a newer release could install a second copy and leave the server HTML in English again. An app
outside this workspace pins the same four. This set was refused once with HeroUI 3.2.6: a modal closed by a
finished request stayed on screen in an app's end-to-end tests. With 3.2.8 the modal and dialog journeys pass,
and the tests that still fail fail exactly as they do on 3.2.7. Its `tailwind-variants` 4 compiles merge tables
that weigh more than version 3 with `tailwind-merge` (a page of an app in this workspace grew 4 KB gzip); Nasim
uses the same 4.0.2 as HeroUI, so a page loads one merge engine. Move all three together and run the apps'
end-to-end tests; `calendarLocale.test.tsx` fails when they split.

The stylesheet loads the system in this order. Tailwind v4 skips `node_modules`, and the workspace
link to Nasim lives there, so `@source` points at the real folder (the path is relative to this
file; this one is an app's `src/app/globals.css`, five folders below the workspace root):

```css
@import 'tailwindcss';
@import '@heroui/styles';
@import '@nyxon/nasim/tokens.css';
@import '@nyxon/nasim/fonts.css';
@source '../../../../../libs/nasim/src';
```

### The smallest setup

`NasimApp` is the one provider. Its `theme` is one decision, so it cannot be set in two minds:

| `theme`             | The scheme                                                                                  | Saved                                                           |
| ------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `"site"`            | The device's until the person picks one (default)                                           | yes, `localStorage` and the cookie                              |
| `"light"`, `"dark"` | Fixed (an app inside another app, a kiosk)                                                  | no                                                              |
| `"telegram"`        | `telegramScheme`, the Mini App's scheme as the app reads it; the device's until it is known | no: the website's choice never leaks in, nor the Mini App's out |

`telegramScheme` exists only with `theme="telegram"` (a type error elsewhere). `NasimApp` from
`@nyxon/nasim` also takes `navigate`, `useHref`, `nativeBack`, `palette`, `accent` and `font`, as described
under [Server and client](#server-and-client); its props are typed as `NasimAppProps` (and `NasimAppTheme`
for the theme pair). `NasimApp` from `@nyxon/nasim/next` takes only `theme`, `telegramScheme`,
`nativeBack` and `locale` (`NasimNextAppProps`): it navigates with Next's router, and the palette, accent and font are
`NasimDocument`'s.

**Next.js (App Router).** `@nyxon/nasim/next` holds the two pieces, and the root layout is the whole setup:
no client providers file, no `navigate`.

```tsx
// app/layout.tsx (a Server Component)
import { NasimApp, NasimDocument } from '@nyxon/nasim/next';
import type { ReactNode } from 'react';
import { palette } from '@/theme/palette';
import { vazirmatn } from './fonts';
import './globals.css';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <NasimDocument className={vazirmatn.variable} palette={palette}>
      <body>
        <NasimApp>{children}</NasimApp>
      </body>
    </NasimDocument>
  );
}
```

`NasimDocument` renders `<html lang="fa" dir="rtl" suppressHydrationWarning>` and its `<head>`: the palette
and the tenant's accent as one stylesheet (`accent`, fitted to the palette), the tenant's `font` as `data-font`,
a fixed `theme` as the class and `data-theme`, and, for `theme="site"` or `"telegram"`, the no-flash script
(`"telegram"` also writes `data-nasim-follow="telegram"`). Every other attribute (`className`, `data-contrast`)
is passed to `<html>`, and a `data-theme` the app passes (the saved choice from the cookie, below) is kept, with
its class, over the theme. `nonce` goes on the script and on the stylesheet, for a Content-Security-Policy. All
of it is in the server's first byte, and the accent's maths runs on the server
only. `NasimApp` from this entry navigates with `next/navigation` itself and tells `AppShell` when the pathname
changes; give it the same `theme` as `NasimDocument`. `next` is an optional peer: only this entry imports it.

**Next.js with the cookie.** An app that already saves the choice in the cookie (`THEME_COOKIE`) and renders
per request passes it as `data-theme`; `NasimDocument` keeps it, with its class, over the theme, so the first
byte is in the saved scheme even before the script runs:

```tsx
// app/layout.tsx (a Server Component)
import { parseThemeMode, THEME_COOKIE } from '@nyxon/nasim';
import { NasimApp, NasimDocument } from '@nyxon/nasim/next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { palette } from '@/theme/palette';
import { vazirmatn } from './fonts';
import './globals.css';

export default async function RootLayout({ children }: { children: ReactNode }) {
  const mode = parseThemeMode((await cookies()).get(THEME_COOKIE)?.value);
  const saved = mode === 'light' || mode === 'dark' ? mode : undefined;
  return (
    <NasimDocument className={vazirmatn.variable} palette={palette} data-theme={saved}>
      <body>
        <NasimApp>{children}</NasimApp>
      </body>
    </NasimDocument>
  );
}
```

**Vite.** The build puts the no-flash script at the end of `<head>` of `index.html`, and `main.tsx` wraps the
root. `@nyxon/nasim/palette` loads no component, so the config can import it:

```ts
// vite.config.ts
import { nasimThemeScript } from '@nyxon/nasim/palette';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'nasim-theme',
      transformIndexHtml: () => [{ tag: 'script', children: nasimThemeScript, injectTo: 'head' }],
    },
  ],
});
```

```html
<!-- index.html: the site theme (theme="site", the default) -->
<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>…</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

A fixed theme needs no script, only the scheme on `<html>`, matching `theme="light"` (or `"dark"`) in
`main.tsx`; drop the plugin:

```html
<!-- index.html: a fixed theme (theme="light") -->
<html lang="fa" dir="rtl" class="light" data-theme="light"></html>
```

```tsx
// src/main.tsx
import { NasimApp, type NasimNavigateOptions } from '@nyxon/nasim';
import { RouterProvider } from '@tanstack/react-router';
import { createRoot } from 'react-dom/client';
import { router } from './router';
import { palette } from './theme/palette';
import './index.css';

// Module scope, so it is stable: React Aria rebuilds every link when it changes.
const navigate = (href: string, options?: NasimNavigateOptions) => void router.navigate({ to: href, replace: options?.replace });

createRoot(document.getElementById('root') as HTMLElement).render(
  <NasimApp navigate={navigate} palette={palette}>
    <RouterProvider router={router} />
  </NasimApp>,
);
```

The stylesheet is rendered inside the tree, so a client-only app has it before its first paint; `font` is set on
`<html>` in the same commit. A router with a base path also passes `useHref`.

**A Telegram Mini App.** `<html>` says the scheme is Telegram's (`data-nasim-follow="telegram"`) and carries the
same script, which then reads Telegram before the first paint: the SDK's `Telegram.WebApp.colorScheme` when the
SDK is already loaded, else the background in the launch address (`tgWebAppThemeParams`), judged as the SDK
judges it, else nothing (the device's scheme shows). If the app loads Telegram's SDK in `<head>`, load it there
synchronously (no `async`, no `defer`) **before** Nasim's script, so the script finds it; the plugin above
puts Nasim's at the end of `<head>`. An app that loads the SDK later (KasbBook and GymCore read the launch
address; PAYNYX loads the SDK after hydration) still gets Telegram's scheme from the address.

```html
<!-- index.html: a Mini App (theme="telegram") -->
<!doctype html>
<html lang="fa" dir="rtl" data-nasim-follow="telegram">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <script src="https://telegram.org/js/telegram-web-app.js"></script>
    <title>…</title>
    <!-- the plugin puts nasimThemeScript here -->
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

The app then reads Telegram's scheme in its one module that talks to the SDK and hands it over; Nasim keeps
what the script painted until then, follows it live and saves nothing. No `setScheme` effect:

```tsx
// src/main.tsx (Vite)
function MiniApp() {
  const scheme = useTelegramColorScheme(); // the app's own hook: Telegram's scheme, or undefined outside it
  return (
    <NasimApp theme="telegram" telegramScheme={scheme} nativeBack navigate={navigate} palette={palette}>
      <RouterProvider router={router} />
    </NasimApp>
  );
}
```

In Next the same three props go on `NasimApp` from `@nyxon/nasim/next`, inside a `'use client'` file of the app
(the scheme is client state), and the layout renders `<NasimDocument theme="telegram">`, which writes the
attribute and the script.

**The no-flash script.** `nasimThemeScript` (also from `@nyxon/nasim/palette`) runs while the page is parsed. On
the website it reads the one key `nasim-theme` from `localStorage`; in a Mini App it reads Telegram as above and
never the saved choice. Whatever it reads is only compared with `"light"` and `"dark"`, and on a match it sets that
class and `data-theme` on `<html>`; nothing read becomes code and nothing else is touched, so it is safe to inline
(pass the page's `nonce` under a Content-Security-Policy). With nothing to go on it does nothing, and `tokens.css`
(or a palette's stylesheet) follows the device. A page that renders its own `<html>` from other tools calls
`nasimDocument({ theme, palette, accent, font })`, which returns `{ attributes, css, script }`, the same things
`NasimDocument` renders (`NasimDocumentOptions`, `NasimDocumentAttributes`); `NasimStyle` renders the stylesheet
alone, in a Server Component or a client tree (with `nonce`, in place: put it in `<head>`).

### The setup before `NasimApp`

`NasimProvider` keeps working with the same props and behaviour, and renders the same tree (`nasimApp.test.tsx`
holds both to the same attributes on `<html>`); it is deprecated. A Next app on it writes a client providers
file with a stable `navigate`, and reads the cookie in its layout (see
[The saved choice, for the server](#the-saved-choice-for-the-server)):

```tsx
// app/providers.tsx
'use client';

import { NasimProvider, type NasimNavigateOptions } from '@nyxon/nasim';
import { useRouter } from 'next/navigation';
import { type ReactNode, useCallback } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  const navigate = useCallback((href: string, options?: NasimNavigateOptions) => (options?.replace ? router.replace(href, { scroll: options.scroll }) : router.push(href, { scroll: options?.scroll })), [router]);
  return (
    <NasimProvider navigate={navigate} defaultMode={inTelegram ? 'telegram' : 'system'} accent={tenant.accent}>
      {children}
    </NasimProvider>
  );
}
```

`defaultMode="system"` is `theme="site"`, `defaultMode="dark" persist={false}` is `theme="dark"`, and
`defaultMode="telegram" persist={false}` with a `setScheme` effect is `theme="telegram" telegramScheme={scheme}`.
A saved default other than the device (`defaultMode="dark"` with `persist`) has no `theme` yet and stays here.

`NasimProviderProps` is `NasimAppProps` without `theme` and `telegramScheme`, with the four props `theme` replaces:

| Prop            | Type                                          | Notes                                                                                                                                                         |
| --------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `defaultMode`   | `"system" \| "light" \| "dark" \| "telegram"` | Used until the person picks one. Default `"system"`.                                                                                                          |
| `persist`       | `boolean`                                     | Save the choice in `localStorage` (default `true`). `false` inside Telegram, where the website's saved choice must not win.                                   |
| `initialMode`   | `ThemeMode`                                   | The saved choice as the server read it from the cookie; `parseThemeMode` makes it (see [The saved choice, for the server](#the-saved-choice-for-the-server)). |
| `initialScheme` | `"light" \| "dark"`                           | The external scheme when it is known at the first render (Telegram's launch theme), so the first paint and the first colours sent to the host are right.      |

The demo page is two lines; keep it out of production. It exists in this workspace only: the package on
npm does not ship `@nyxon/nasim/demo`.

```tsx
// app/nasim/page.tsx
import { NasimDemo } from '@nyxon/nasim/demo';
import { notFound } from 'next/navigation';

export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <NasimDemo />;
}
```

### Server and client

Every module that holds state, effects, context or an event handler starts with `'use client'`, and
nothing reads `window`, `document` or `localStorage` while a component renders. A Server Component
may import from `@nyxon/nasim` and render the presentational parts with plain props: `KeyValueList`,
`Stepper`, `Cover`, `LoadingState`, `EmptyState` (with an `href` action), `StatusChip`, `TrendChip`, `StatCard`,
`Sparkline`, `SectionCard`, `Collapsible`, `StaticTable`, `ColumnChart`, `BarTable`, `NasimStyle` and the skeletons, the document helpers (`nasimDocument`, `nasimThemeScript`), the colour helpers
(`readableAccents`, `accentRatios`, `parseHex`, `toHex`, `oklchToRgb`, `contrastRatio`, `SCHEMES`,
`MIN_UI`, `MIN_TEXT`), the palette helpers (`paletteCss`, `checkPalette`, `paletteSchemes`) and the
theme cookie helpers (`THEME_COOKIE`, `parseThemeMode`). Everything else is a client component: render it from a Server Component with props
that serialize (no functions), or inside a client component; `Kbd`, whose `keys` are plain strings, is
one of these (HeroUI's key caps it draws are client components). A Server Component cannot dot into a
client module, so compound primitives (`Card.Header`, `Select.Trigger`) belong in client components.

React Aria words some labels itself (the breadcrumb list, a colour swatch and its colour's name, a drag
handle) and reads the Persian dictionary described below from `window`, which a server does not have;
its own dictionaries have no `fa-IR`, so a server render fell back to English while the browser said
Persian, and React does not patch an attribute that differs on hydration. So on the server Nasim answers
the same lookup (`LocalizedStringDictionary.getGlobalDictionaryForPackage` in `@internationalized/string`)
with the same dictionary when the module loads, and those labels are Persian from the first byte. Like the
`window` global in a browser, it holds for the whole process: a server that renders Nasim renders every
React Aria string in it in Persian. `serverStrings.test.tsx` fails if it stops working. Nasim also names
the labels its own components own (the number field's steppers, the search box's clear button, the select
placeholder, spinners, close buttons and the toast region) with its Persian strings.

The first frame is in the right scheme when `<html>` says it or says nothing that needs saying: a fixed theme with
`class` and `data-theme` on `<html>` (`NasimDocument theme="light"` or `"dark"` writes them; in Vite, `index.html`), a saved
choice through the cookie into `data-theme` or through the no-flash script, a Mini App through
`data-nasim-follow="telegram"` and the script, and the device with no choice at all, which `tokens.css` and a palette's
stylesheet follow by themselves. A light theme that reaches `<html>` none of these ways (`NasimApp theme="light"`
with neither `NasimDocument` nor the class in `index.html`, a saved light choice with neither the cookie nor the
script, a Mini App without the attribute) paints dark for its first frames on a dark device. The tenant's accent
and font are in the server's first byte with `NasimDocument` (or `nasimDocument`). While the page hydrates the theme controller
leaves `<html>` as it found it, and writes once it knows the saved choice and the device.

`NasimApp` (like `NasimProvider` before it) gives you, in one place:

- `I18nProvider locale="fa-IR"`: Persian numerals, Jalali calendars, RTL. `locale="en-US"` (or any
  left-to-right locale) on `NasimApp` turns the arrow keys, the menus' side and the sliders the other
  way; set `lang` and `dir="ltr"` on `<html>` with it (`NasimDocument` passes both through).
- React Aria's own strings in Persian ("Close", "Loading", "Dismiss" and the rest). React Aria has
  no override API, so the strings are installed through its global dictionary when this module
  loads (in a browser on `window`, on a server through the lookup above), built from the complete en-US dictionary with the Persian keys laid
  over it. A test fails if the install breaks.
- `navigate`: with the host router's push, `LinkButton`, `Link` and menu items navigate without a
  page load. Without it they are plain links. An address with a scheme or a `//host` (Telegram, a
  phone number) is never handed to the router.
- The theme controller, the tenant accent and font, and the toast region.

The table is the props of `NasimApp` from `@nyxon/nasim`, typed as `NasimAppProps`; the one from
`@nyxon/nasim/next` takes only `theme`, `telegramScheme`, `nativeBack` and `locale`, and the older `NasimProvider`'s are
under [The setup before `NasimApp`](#the-setup-before-nasimapp). `NasimNavigate` and `NasimNavigateOptions`
(`{ replace?: boolean; scroll?: boolean }`, what `routerOptions` on a `Link` or `LinkButton` carries) are
exported too:

| Prop             | Type                                        | Notes                                                                                                                                              |
| ---------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `theme`          | `"site" \| "light" \| "dark" \| "telegram"` | Where the scheme comes from, as one decision (see [The smallest setup](#the-smallest-setup)). Default `"site"`.                                    |
| `telegramScheme` | `"light" \| "dark"`                         | Only with `theme="telegram"`: Telegram's scheme as the app reads it; until it is known, the device's.                                              |
| `palette`        | `Palette`                                   | The product's own colours and radius, rendered as a stylesheet on the server too (see [A product's own palette](#a-products-own-palette)).         |
| `navigate`       | `NasimNavigate`                             | Optional. `(href, options?) => void`: the host router's push or replace. Enables in-app link navigation. Keep it stable.                           |
| `useHref`        | `(href: string) => string`                  | Optional. The address a link shows, for a router with a base path; may be a hook. It is called for every link and ignored for an external address. |
| `nativeBack`     | `boolean`                                   | The host app has its own back button (Telegram's BackButton): `PageHeader` then draws no back arrow. Default `false`.                              |
| `accent`         | `string` (`#rrggbb`)                        | The reseller's brand colour. Optional.                                                                                                             |
| `font`           | `string`                                    | The reseller's font: an id with a rule in `fonts.css`. Optional; none (or `vazirmatn`) leaves the page in Vazirmatn.                               |

### `useTheme`, `ThemeMode`, `ColorScheme`

```tsx
const { mode, setMode, scheme, setScheme } = useTheme();
```

| Field             | Meaning                                                                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`            | `ThemeMode`: `"system"`, `"light"`, `"dark"` or `"telegram"`.                                                                                                          |
| `setMode`         | Changes the mode and, with `theme="site"`, remembers it in `localStorage` and in the cookie `nasim-theme`; choosing `"system"` there forgets the saved choice instead. |
| `scheme`          | `ColorScheme` (`"light"` or `"dark"`): what is applied to `<html>` right now.                                                                                          |
| `setScheme`       | Feeds the external scheme that `"telegram"` mode follows. Ignored in other modes.                                                                                      |
| `automatic`       | The mode that follows the host: `"telegram"` where the app starts in it, else `"system"`.                                                                              |
| `automaticScheme` | The scheme `automatic` shows right now: Telegram's fed scheme or the device's.                                                                                         |

The controller writes `class` and `data-theme` on `<html>`, and `data-font` for a `font`; `NasimApp` renders the
accent as a stylesheet (the older `NasimProvider` sets `--nasim-accent-*` on `<html>` instead). It
does not import Telegram: with `NasimApp` the app passes `telegramScheme` (see [The smallest setup](#the-smallest-setup));
with `NasimProvider` it feeds `setScheme` from the one place that talks to the Mini Apps SDK. In
`"telegram"` mode with nothing fed yet it follows the device. The saved choice is read after
hydration, so the first client render agrees with the server's.

```tsx
import { useTelegramColorScheme } from '@/lib/telegram';

function TelegramTheme() {
  const { setScheme } = useTheme();
  const scheme = useTelegramColorScheme(); // follows Telegram's theme live, null outside it
  useLayoutEffect(() => {
    if (scheme) setScheme(scheme); // before the first paint, so there is no flash
  }, [scheme, setScheme]);
  return null;
}
```

That effect is the older way; `NasimApp theme="telegram" telegramScheme={scheme}` replaces it. Render `TelegramTheme` inside `NasimProvider` and start with `defaultMode="telegram"`,
`persist={false}` and `initialScheme` set to the same Telegram scheme (it is known synchronously at
launch), so the first render is already in it. A theme picker is three or four buttons calling `setMode` (see the demo).

### `useOverlayStack`, `useRegisterOverlay`

Open layers form a stack, so something outside them can close "the top layer" without knowing which
screen opened what: Telegram's BackButton closes the top sheet before it navigates back. Every Nasim
dialog, sheet, panel, the image viewer, the shell's drawer, the action bar, and every open menu, select
and popover register themselves while they are open. A layer rendered inside another is deeper than it,
so a panel and the confirmation inside it that open together close child first.

One table decides what closes a layer, for every one of them:

| The layer is            | Escape | Back | Backdrop, drag | Its close button |
| ----------------------- | ------ | ---- | -------------- | ---------------- |
| plain                   | yes    | yes  | yes            | yes              |
| `isDismissable={false}` | no     | yes  | no             | yes              |
| `isBusy`                | no     | no   | no             | no               |
| `isBusy`, 10 s on       | no     | yes  | no             | yes              |

Busy wins: a request still running is closed by nothing, so its result is seen. A request that never settles
(a stalled connection in a web view) must not trap the person, so once a layer has been busy for
`BUSY_ESCAPE_MS` (10 seconds) its two deliberate ways out, the close button (or cancel) and the host's Back,
work again; the backdrop, a drag and Escape stay blocked while it is busy. The request is not cancelled:
the layer only closes, the button then reads «بستن», and when that run settles later it acts on nothing (a dialog
reopened meanwhile starts fresh, not busy); report its outcome from your own promise handlers (a toast). Back is navigation the host owns, so it still closes a layer that is not dismissable.

```tsx
const { count, covering, closeTop } = useOverlayStack(); // count of open layers; closeTop() is false when none

useRegisterOverlay(isOpen, () => setOpen(false)); // for a layer of your own; returns its depth
```

A third argument, `isStep`, registers a step of the page instead of a layer over it (`SplitView`'s detail over
its list on a phone): Back still closes it and `count` includes it, so the host's Back button shows, while
`covering` leaves it out. What must rest under a layer and go on under a step reads `covering`: a list's
auto-refresh (`ListToolbar.Refresh`) does.

### `usePageHeading`

The title of the page on screen, announced by its `PageHeader` (the h1 one) and `undefined` when
the page has none. A bar above the page uses it to avoid saying the same thing twice.

```tsx
const named = usePageHeading() === screenName; // the page already says it: leave the bar's title out
```

### `useNativeBack`

`true` when `NasimApp` was given `nativeBack`: the host shows a back button, so a page draws
none. `PageHeader` reads it for you; use it only for a back control you draw yourself.

### `useBottomBar`

A bar your app draws at the bottom of the screen (a tab bar) would hide toasts, which sit just
above the safe area. Put the returned ref on the bar: its height, safe-area padding included, is
published as `--nasim-bottom-bar`; toasts, the `ActionBar` and the last row of `AppShell`'s page rise above it.

```tsx
const bar = useBottomBar<HTMLElement>();
return (
  <nav ref={bar} className="px-safe pb-(--nasim-safe-bottom)">
    ...
  </nav>
);
```

### Tenant accent

`accent="#0b5cad"` sets the brand colour for both themes. `NasimDocument` works it out on the server; `NasimApp`
renders it as a stylesheet in its tree; the older `NasimProvider` sets it on `<html>` after loading its maths as a chunk of
its own. One colour cannot serve both: a deep red
that reads on white vanishes on a dark surface, and a bright yellow does the opposite. So for each
theme the colour keeps its hue and chroma and moves in lightness only as far as it must, until

- the accent has at least 3:1 against that theme's page, surface and secondary surface, so
  buttons, switch tracks and spinners stay visible;
- text on the accent, and on its hover shade, has at least 4.5:1 (light or dark text is chosen);
- `--accent-soft-foreground` has at least 4.5:1 on the soft tint that chips and alerts use and on
  the secondary button's fill.

The two results are set on `<html>` (by a stylesheet rule on `html`, or inline) as `--nasim-accent-light` and
`--nasim-accent-dark`, each with a `-foreground` partner, and `tokens.css` maps `--accent` to the one for the active theme. They
must be on `<html>`, not on a wrapper: HeroUI derives hover and soft tones there with
`color-mix()`. A value that is not a hex colour is ignored. The defaults in `tokens.css` obey the
same rules, and `tokens.test.ts` and `accent.test.ts` measure them for black, white, yellow, blue,
green and red and for every hue and lightness in between.

A screen that lets an admin pick the colour can show what the shop will really use. `readableAccents`
returns the accent and its text colour for each theme, or `null` for a value that is not a colour and for
one where no lightness of its hue passes every contrast rule in one of the themes (possible against a
product's palette, `paletteSchemes`);
`accentRatios` measures them against the page of a theme in `SCHEMES`, with `MIN_UI` and `MIN_TEXT` as the
limits. `parseHex`, `toHex` and `oklchToRgb` turn a colour between hex and the maths, and `contrastRatio`
measures two of them (WCAG 2, 1 to 21).

### A product's own palette

`accent` fits one brand colour into Nasim's grey surfaces. A product that has its whole palette (green on
navy, say) hands it over instead: surfaces, text, the accent and the four statuses, in light and
dark, as `#rrggbb`. Nasim writes it as a stylesheet, checks it against the same contrast rules as its
own tokens, and every component follows it. Nothing else in the app names a colour.

```tsx
// src/theme/palette.ts
import type { Palette } from '@nyxon/nasim';

export const palette: Palette = {
  radius: '0.625rem',
  light: {
    background: '#f5f8f7',
    foreground: '#121f30',
    surface: '#ffffff',
    surfaceSecondary: '#eaf2ee',
    surfaceTertiary: '#e1ece6',
    overlay: '#ffffff',
    muted: '#526477',
    border: '#d7e3dd',
    fieldBorder: '#6a7e8e',
    accent: { fill: '#07744a', onFill: '#ffffff' },
    success: { fill: '#08784d', onFill: '#ffffff', tint: '#e2f3ea', text: '#08784d' },
    warning: { fill: '#8a5700', onFill: '#ffffff' },
    danger: { fill: '#b42338', onFill: '#ffffff' },
    info: { fill: '#245baa', onFill: '#ffffff' },
  },
  dark: {
    // the same keys again
  },
};

// app/layout.tsx (Next): NasimDocument from @nyxon/nasim/next renders it on the server
<NasimDocument palette={palette}>
  <body>
    <NasimApp>{children}</NasimApp>
  </body>
</NasimDocument>;

// src/main.tsx (a client-only app): NasimApp from @nyxon/nasim takes it
<NasimApp palette={palette}>{children}</NasimApp>;
```

What each key means, and the number it must hold (`checkPalette` measures all of them):

| Key                                                                   | Is                                                                                                                        | Holds                                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `background`, `surface`, `surfaceSecondary`                           | The page and the cards on it (`surfaceTertiary` is also HeroUI's `--default`)                                             | `foreground` and `muted` at 4.5:1 on each                                        |
| `surfaceTertiary`, `overlay`                                          | Hovered rows and neutral chips; menus, popovers and dialogs                                                               | the same                                                                         |
| `fieldBorder`                                                         | The edge of a checkbox, a radio and an off switch always, and of every field under more contrast (`data-contrast="more"`) | 3:1 on every surface                                                             |
| `border`                                                              | Dividers, card edges, and a field's edge at rest (`--field-border-rest`)                                                  | nothing; with no `fieldBackground` a field at rest is the surface with this edge |
| `accent.fill`, `accent.onFill`                                        | The brand: buttons, links, the active tab                                                                                 | fill 3:1 on every surface; text on it 4.5:1, hovered                             |
| `success`, `warning`, `danger`, `info` (`fill/onFill`)                | The four statuses, solid                                                                                                  | text on the fill 4.5:1, hovered too                                              |
| `danger.fill`                                                         | Also error text                                                                                                           | 4.5:1 on every surface                                                           |
| `<role>.tint`, `<role>.text`                                          | The soft pair of a chip or alert                                                                                          | text 4.5:1 on the tint over every surface                                        |
| `focus`                                                               | The focus ring (default: the accent mixed into the text)                                                                  | 3:1 on every surface                                                             |
| `shadow`, `overlayShadow`, `backdrop`, `fieldBackground`, `separator` | Optional; the theme's own when left out                                                                                   | `fieldBackground` carries the field rules                                        |

A role without `tint` and `text` gets its fill at 15% (12% in dark) as the tint and its fill mixed with
the page text as the text, so a tenant `accent` keeps working over a palette: it is fitted against
the palette's surfaces (`paletteSchemes`) instead of Nasim's. An explicit `tint` on the accent
switches that off for the accent's soft pair.

Test the palette where the product keeps it, so a change that breaks a rule fails the build:

```ts
import { checkPalette } from '@nyxon/nasim/palette';

it('keeps every contrast', () => expect(checkPalette(palette)).toEqual([]));
```

`@nyxon/nasim/palette` holds the types, `checkPalette`, `paletteCss` and `paletteSchemes` without any component,
and the colour maths (`parseHex`, `contrastRatio`, `luminance`), for a test or a server module.

`checkPalette` returns `{ scheme, pair, ratio, min }` for every pair that fails (an empty list when the
palette is sound) and throws on a value that is not `#rrggbb`: a colour is written into a stylesheet,
so nothing else gets through. `paletteCss` is the stylesheet itself. It is qualified with `html`, so
it wins over `tokens.css` whatever loads last, and it holds a `prefers-color-scheme: dark` rule for a
page with no saved choice, so with a palette a dark device paints dark from the first byte (without one,
see [Server and client](#server-and-client)). The `info` status
(`bg-info-soft text-info-soft-foreground`) exists in Nasim's own tokens too, for informational
messages that are neither good nor bad news.

### The saved choice, for the server

The theme controller keeps the choice in `localStorage` and in the cookie `THEME_COOKIE`
(`nasim-theme`). A layout that renders per request reads the cookie and passes the explicit choice to
`NasimDocument` as `data-theme` (**Next.js with the cookie**, under [The smallest setup](#the-smallest-setup)),
so the first byte, the server render and the first client render agree and nothing flashes. An app on the older
`NasimProvider` renders `<html>` itself and also hands the mode to the provider as `initialMode`:

```tsx
// app/layout.tsx (a Server Component)
const mode = parseThemeMode((await cookies()).get(THEME_COOKIE)?.value);
const explicit = mode === 'light' || mode === 'dark' ? mode : undefined;

<html lang="fa" dir="rtl" data-theme={explicit} suppressHydrationWarning>
  <body>
    <Providers initialMode={mode}>{children}</Providers>
  </body>
</html>;
```

`parseThemeMode` returns the mode a saved value stands for, or `undefined` for anything else, so a
stale or foreign cookie is ignored. A `theme` other than `"site"` writes neither the storage nor the cookie. The cookie is
`nasim-theme=<mode>; Path=/; Max-Age=31536000; SameSite=Lax`, plus `; Secure` on https; going back to the
default mode removes it (`Max-Age=0`, same `Path` and `SameSite`).

A website may set its own default and key: `defaultScheme="dark"` shows until the person picks, and going back
to it forgets the choice; `storageKey` keeps the choice under the app's own `localStorage` key. Give
`NasimApp` and `NasimDocument` the same two props; `nasimThemeScriptFor` takes the key and returns the script for it.

Nasim answers React Aria's own words in Persian on a server, for the whole process. A server that also renders
pages without Nasim calls `keepReactAriaServerStrings` (also in `@nyxon/nasim/palette`) once, before it renders.

## Tokens (`tokens.css`)

Semantic names over HeroUI's variables, defined once for light and dark. The default theme comes from
NYXON's brand (`docs/DESIGN.md`): its midnight for the neutrals, its star for the accent. The gallery's
«تم نسیم» section shows every value below on the page.

| Group    | Tokens                                                                                                                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surfaces | `background`, `surface`, `surface-secondary`, `surface-tertiary`, `default` (tracks, the secondary button), `overlay`, `field-background`                                                                     |
| Text     | `foreground`, `muted` and `danger` (4.5:1 or more on every surface), and each status's `*-soft-foreground` on its `*-soft` tint                                                                               |
| Fills    | `accent`, `success`, `warning`, `danger`, `info` (3:1 or more on the page and surfaces), with `*-foreground` for text on them; `danger-fill` and `-foreground` (the danger button: white text in both themes) |
| Lines    | `border` (a card's edge), `separator` (between rows), `field-border-rest` (a field at rest), `field-border` (the 3:1 edge), `default-edge` (the rim of a `default` fill: secondary button, close disc)        |
| Depth    | `--surface-shadow` (`shadow-surface`), `--overlay-shadow` (`shadow-overlay`), `--field-shadow`, `--field-shadow-raised` (a field on a surface), `--backdrop`                                                  |
| Fields   | `--field-background`, `--field-border-rest` and `-hover`, `--field-border`, `--field-border-hover`, `--field-border-focus`                                                                                    |
| Focus    | `--focus`                                                                                                                                                                                                     |
| Geometry | `--radius` (0.5rem), `--field-radius` (0.75rem), `--nasim-page-gutter`, `--nasim-tap-target` (44px)                                                                                                           |
| Cards    | `--card-<tone>-from`, `--card-<tone>-to`, `--card-foreground`, `--card-foreground-muted` (`BankCard`)                                                                                                         |
| Viewer   | `--viewer-background`, `--viewer-foreground`, `--viewer-muted` (`ImageViewer`, dark in both themes)                                                                                                           |

The theme, in oklch:

|                           | Light                                               | Dark                                                                                          |
| ------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Page                      | `background` 0.975, hue 275                         | `background` 0.12, hue 275                                                                    |
| Card, dialog              | `surface`, `overlay` white                          | `surface` 0.19, `overlay` 0.215                                                               |
| Raised, hovered           | `surface-secondary` 0.965, `default` 0.94           | `surface-secondary` 0.21, `default` 0.22                                                      |
| Field                     | white, HeroUI's soft shadow, a 1.27:1 hairline      | 0.27: a fill step above its card, a raised layer or a dialog (1.16:1 or more), a lit top line |
| Text                      | `foreground` 0.2 ink, `muted` 0.5                   | `foreground` 0.955 cream (hue 85), `muted` 0.72                                               |
| Card edge                 | `border` 0.92: 1.27:1 on a card, 1.18:1 on the page | `border` 0.255: 1.17:1 on a card, 1.29:1 on the page, drawn on every card                     |
| 3:1 edge (`field-border`) | 0.62: 3.1–3.7:1                                     | 0.56: 3.1–4.3:1                                                                               |
| Accent                    | 0.51 0.2 277 (#504fd5), white text 6.0:1            | 0.525 0.18 277 (#5558cf), white text 5.5:1 (4.5:1 hovered)                                    |
| Success, danger, info     | 0.49–0.51 fills, white text                         | 0.67–0.72, saturated, dark ink                                                                |
| Warning                   | orange 0.64 0.155 57, dark ink                      | 0.8 0.15 75, dark ink                                                                         |

How the theme separates things:

- **Surfaces step, lines whisper.** Page, card, raised layer and field differ in lightness. In dark a card
  reads by its fill (page 0.12, card 0.19, about the step HeroUI takes) and the `border` hairline draws its outline; in light a
  card has a hairline (1.15–1.45:1) beside its shadow. `separator` is quieter still.
- **Light lifts with shadow, dark with lightness.** `shadow-surface` is a short two-layer drop in light and
  a faint lit top line in dark. Dialogs and menus (`shadow-overlay`) have an ambient edge and a long drop in light,
  and in dark a lit top line, a ring in `border` and a deep drop.
- **A field is a filled shape, as HeroUI draws it.** At rest a text field, text area, select, number, date,
  search, combo or colour field wears `--field-border-rest`: the card's hairline, white on white with a soft
  shadow in light, a fill step in dark. Hovered, the hairline firms (`--field-border-rest-hover`); focused, it
  takes the 2px accent ring; invalid, it keeps a danger edge. Checkbox, radio and an off switch are small and
  must be found, so they always wear `field-border`, 3:1 on every surface.
- **On a card, a dialog, a drawer, a sheet or a popover a field is filled** (HeroUI's `secondary` field,
  with nothing asked of the screen): it takes `--field-background-raised`, `default` in light (1.19:1 on white)
  and the dark field fill in dark, with no shadow; under more contrast it keeps the page's fill and the 3:1 edge. A palette's `fieldBackground` is the fill everywhere; a
  palette without one gets its `surfaceTertiary` on surfaces in light, and `checkPalette` holds its
  `fieldBorder` and `muted` on that fill.
- **The focus ring** is the accent mixed into the page text: indigo in light, the star (NYXON's `#a8b2ff`
  family) in dark, 3:1 or more on every surface. The soft accent text in dark is the star too.

### More contrast, and WCAG 1.4.11

Nasim's way to WCAG 1.4.11 (3:1 for the edge of a control) is a contrast mode. Under
`@media (prefers-contrast: more)`, or when the app sets `data-contrast="more"` on `<html>` (beside
`data-theme` and `data-font`), `--field-border-rest` becomes `field-border` and every field wears the 3:1
edge (3.1–3.7:1 in light, 3.0–3.9:1 in dark, a hovered or selected row included). A product that must meet 1.4.11 by default sets the attribute
in its root layout. Forced colours are unchanged: every field keeps its 1px border, which the system paints.

Do not write text in `accent` or a status fill. As plain colours they are fills and edges, and a tenant's
accent is only guaranteed 3:1. Coloured text uses the soft pair: `text-accent-soft-foreground` on
`bg-accent-soft` (chips and alerts already do; the secondary button puts it on `default`, which the accent
rules cover too), 4.5:1 or more in both themes; the soft text also holds 4.5:1 straight on every surface.

`tokens.test.ts` asserts all of it in both themes: every text and fill pair, a fill's text when hovered,
every soft pair on every surface, the card edge's and the resting field edge's ceiling, the 3:1 edge on
every surface and on fields under more contrast, the focus ring on every surface, and the dark fill step.

### Safe areas

`--nasim-safe-top`, `--nasim-safe-right`, `--nasim-safe-bottom`, `--nasim-safe-left` hold the room
a screen must leave for the device and for Telegram. Each is the larger of the device's
`env(safe-area-inset-*)` and Telegram's safe-area plus content-safe-area insets, read from
`--tg-safe-area-inset-*` and `--tg-content-safe-area-inset-*` (the names Telegram's own script
uses; the app binds them from the SDK's state and keeps them current on `safe_area_changed`) or,
failing those, the SDK's longer `--tg-viewport-*` names. Outside Telegram they are the device
insets. To force a value, set the variable on `<html>`. The Mini App shell also reads
`--tg-viewport-stable-height` for its own height.

`PageHeader placement="top"` and `BottomSheet` respect them. Your own fixed bars should too. The
left and right insets are physical, so they have their own utilities: `px-safe` pads by the insets
alone, `px-page` by the page gutter or the inset, whichever is larger, and `p-page` does that on
all four sides.

```tsx
<nav className="fixed inset-x-0 bottom-0 px-safe pb-(--nasim-safe-bottom)">...</nav>
```

### Touch targets

Primary actions on a phone are at least 44px: use `size="lg"` (44px on phones, 40px on desktop)
for the main button of a screen. `SubmitButton`, `EmptyState`, `ErrorState`, `ConfirmDialog` and
the `PageHeader` back button already do. Under `(pointer: coarse)` icon-only buttons (a secret's eye, a
file's remove), close buttons, a tag's remove button, the number-field steppers, the calendar's month
arrows, a date's calendar and clear buttons and a combo box's arrow keep their look but get a 44px hit
area. Every field's box (a text field, an input group, a select, a combo box, a date's segments) is 44px
tall by rule, a checkbox's or a radio's row with its label is a 44px target, switch rows are 44px, the
small text buttons of a field («جایگزینی», «پاک کردن همه», «انتخاب فایل») are 44px tall, and a calendar day
is a 44px cell, so the month grows to 308px.

### Left-to-right values

Technical values (ids, links, codes, phone numbers) keep `dir="ltr"` so Latin text and digits read
correctly, and they sit on the RTL start edge, the right: `TextField dir="ltr"` and `CopyField`
right-align their text, and so does a `ltr` value in a `stacked` `KeyValueList`. In a two-column
`KeyValueList` row the value cell is at the row's end, so a `ltr` value aligns left there. Inside a
sentence or a cell such a value is `LtrText`, or any element with the class `nasim-ltr`: isolated, with its
Latin digits as typed.

### Digits and fonts

Nasim chooses the font; the app loads it. `fonts.css` holds one `[data-font="<id>"]` rule per font
(its family and its digit feature) and the default rule for `:root`; it has no `@font-face`. A rule
takes the family from `--font-<id>` when the app exposes one (`next/font` with `variable:
'--font-vazirmatn'`, which brings its own fallback list) and otherwise names the family, which the
app then declares with its own `@font-face`. A font the app does not load is a font the page cannot
use, so a tenant's `font` id must be one the app ships. The default is Vazirmatn, `--font-vazirmatn`,
and it must be the cut that has Latin letters and digits (the `vazirmatn` package's
`Vazirmatn[wght].woff2`); the non-Latin cut (`Vazirmatn-NL`) needs a Latin face in front of it, or Latin
silently falls back to Tahoma. `font="estedad"` on `NasimApp` (in Next, on `NasimDocument`) puts `data-font` on `<html>`, so the
whole page follows; on any element `data-font` with `font-sans` previews that font. `html` takes its
`font-feature-settings` from the font: `"ss01"` in Vazirmatn and `"ss20"` in Estedad draw ASCII digits as
Persian digits while the text stays ASCII (copied numbers still scan); the other builds have Persian digits
built in. `font-mono` ignores the feature, so technical values keep Latin digits. Use `tabular-nums` only
where numbers must line up (balances, prices, countdowns). To add a font: the app loads it and its
license, and `fonts.css` gets a rule with its id and digit feature.

Figures are proportional unless the page asks otherwise: Vazirmatn spaces its tabular Persian digits apart
(«۵۰,۰۰۰» read as «۵ ۰ , ۰ ۰ ۰»), so `tabular-nums` changes nothing by default. `data-digits="tabular"` on
`<html>` turns tabular figures on, for a page whose font keeps them tight. `data-digits="proportional"`, the
older switch, still works and now says what the default already does.

## Composites

Each is one idea in one file (a part splits when it stops being one idea, not at a line count), takes
copy as props and uses Nasim's strings for its own words. The
examples read their copy from `t`, the app's own strings module, as screens must: `t.services.title`
and the like stand for keys you add there.

### `PageHeader`

A page or section heading with an optional back link and actions.

```tsx
<PageHeader title={t.services.title} description={t.services.subtitle} backHref="/" actions={<Button size="sm">{t.shop.buy}</Button>} />
```

`as` (`"h1"` default, `"h2"`, `"h3"`), `size` (`"page"`, `"section"`), `placement` (`"content"`
default; `"top"` when the header is the first thing on screen and must clear the safe areas).
`description` may be a node, `meta` is a small line under it (a status chip, the last update) and the
actions go under the title on a narrow screen. `moreActions` (`PageHeaderAction`: `{ id, label, icon?,
href?, onPress?, tone? }`) are the page's other actions: buttons before `actions` where the header has
room, one «کارهای بیشتر» menu below 32rem of its own width.

### `Breadcrumbs`

The trail to the current page. `items` run from the root to the page (`BreadcrumbItem`:
`{ id, label, href?, textValue? }`; `textValue` is the words of a step whose `label` is a node, for the menu of
folded steps, and a trail with a node step that has none wraps instead of folding):
every step but the last is a link (in-app through `NasimApp`'s router, like every `Link`) and the last
is the current page, marked `aria-current="page"` and not a link, whatever `href` it carries. The steps read
from the start (right) to the end, with a chevron between them that HeroUI turns for a right-to-left page and
hides from a screen reader. A trail that does not fit on one row keeps its first step and the page, folds the
steps between into a menu («بخش‌های میانی مسیر») and cuts the page's name with an ellipsis, so a bar stays one
row; it measures itself. It is a navigation landmark named
«مسیر صفحه» (`t.breadcrumbs`), or by `label`. Links keep a 44px target on a coarse pointer.

```tsx
<Breadcrumbs
  items={[
    { id: 'home', label: t.nav.home, href: '/' },
    { id: 'services', label: t.nav.services, href: '/services' },
    { id: 'one', label: service.name },
  ]}
/>
```

### `SubmitButton`

The form's submit button: `type="submit"`, medium (44px tall under a finger), full width on a phone and its
own width from `sm` up (`fullWidth` keeps it full at every size, `fullWidth={false}` never; an auth card
passes `fullWidth size="lg"`). Inside `FormRoot` or `ActionForm` it
shows the spinner while the form is pending (its submit, or the `isPending` the form was given). While it
runs the button is disabled, so clicks and Enter cannot submit twice, and the focus returns to it when it
is enabled again; it is deliberately not React Aria's `isPending`, whose announcement points at the
button's own id and dangles (axe `role-img-alt`) when a form closes or is replaced on success.
Outside a form, pass `isPending` yourself.

```tsx
<SubmitButton>{t.common.confirm}</SubmitButton>
```

### `ThemeToggle`

A round icon button that flips light and dark. It shows the other theme's icon and is named for the press
(`lightLabel`, `darkLabel`: the app's words). It stores the other theme, except when that is what the host
already shows (the device, or Telegram): then it hands the choice back (`automatic`), so a person who
flips twice is on «follow my device» again. Disabled until hydration, because the server does not know
the device's scheme.

```tsx
<ThemeToggle lightLabel={t.theme.light} darkLabel={t.theme.dark} />
```

### `Kbd`

A keyboard shortcut in HeroUI's key caps: `keys` in order (`["ctrl", "K"]`). A key Nasim knows (`KbdKey`: the
modifiers, enter, escape, tab, space, delete, the arrows, page and line keys) is drawn as its cap, in the Latin
letters of the keyboard («Ctrl», «Esc», an arrow for an arrow; HeroUI's own Mac symbols read as «^» and a stray
icon in a Persian font), with its Persian name («کنترل») on hover and, as hidden text, for a screen reader; any
other string is drawn as it is. The group is left to right whatever the page direction. `variant` is `"default"`
or `"light"` (no fill, for a key on a tinted ground). A Server Component may render it.

```tsx
<Kbd keys={['ctrl', 'K']} />
```

### `LtrText`

A Latin value inside Persian, one a person types or compares character by character (an order id, a
username, an IP, an email, a link, a hash, a card number): an isolated left-to-right island, so the bidi
algorithm neither reorders it nor lets it reorder the sentence, with the Latin digits that were typed (the
page's `ss01` draws ASCII digits as Persian everywhere else). `mono` takes the monospace face; `truncate` keeps
one line and cuts the middle, keeping the last eight characters, while the whole value is still what is
copied and read. The rule is also the class `nasim-ltr` in `tokens.css`, for a cell or a field's value; on a
block it aligns by its parent's direction. Amounts, counts and dates are not such values: they stay Persian.
A Server Component.

```tsx
<p>
  {copy.order} <LtrText>{order.id}</LtrText> {copy.paid}
</p>
```

### `LoadingState`

```tsx
<LoadingState />
<LoadingState size="inline" label={t.orders.checkingPayment} />
```

The default fills a page (centred, tall); `size="inline"` fits inside a card or list. It is an
`<output>` (a polite live region), so the label is announced.

### `EmptyState`

```tsx
<EmptyState title={t.services.emptyTitle} description={t.services.emptyHint} action={{ label: t.shop.browse, href: '/shop' }} />
```

`action` is `{ label, href }` or `{ label, onPress }`, or your own element when the next step needs
more than a button (two buttons, a button that is only there for some people). `description` may be a
node. An empty screen should always offer the next step. `icon` replaces the default. The title is an `h2`; pass `as="h1"` when the state is the
whole page. When a screen swaps a state in (a request failed, a wait ended), pass `titleRef` and
focus it: the title becomes focusable, so the keyboard is where the news is and a screen reader
hears it.

### `ErrorState`

```tsx
<ErrorState onRetry={refetch} supportHref={supportUrl} requestId={error.requestId} />
```

Defaults to a generic title and a connection hint; pass `title` and `message` for specific cases.
`requestId` is shown as a tracking code in a monospace `<bdi>`, so a Latin id reads left to right. The title is an `h2`;
pass `as="h1"` when the state is the whole page, and `titleRef` to move focus to it like `EmptyState`.
`retryIn` (seconds) keeps the retry button disabled, counting down, for a server that said when to come back;
a new `retryIn` (a second 429) starts the count again.
Children are detail under the message, announced with it (the fields a server refused).

### `ResultState`

```tsx
<ResultState status="success" title={t.pay.done} code={payment.ref} action={{ label: t.pay.toService, href }} />
```

How an action ended, as a whole view, one family with `EmptyState` and `ErrorState`: `status`
(`success`, `failure`, `pending`, `cancelled`) picks the drawn mark and its tone; `title`, `description`;
`details` (KeyValueList rows) for a short receipt; `code` a tracking code, left to right, that copies;
`action` and `secondaryAction` like `EmptyState`'s. The words are a polite live region, an alert for a
failure; pass `titleRef` and focus it when a flow swaps the result in. Fits a page, a `Modal` and a
`BottomSheet`. Server-renderable with `href` actions.

### `ConfirmDialog`

An alert dialog for destructive or money-moving actions. `tone="danger"` for irreversible ones.

```tsx
<ConfirmDialog isOpen={open} onOpenChange={setOpen} tone="danger" title={t.services.deleteTitle} description={t.services.deleteWarning} confirmLabel={t.services.delete} onConfirm={() => removeService.mutateAsync(id)} />
```

`onConfirm` may return a promise: the button shows the spinner, Escape and the backdrop are
disabled meanwhile, and the dialog closes when it resolves. If it rejects the dialog stays open;
report the error yourself (toast, mutation `onError`). Escape and the cancel button close it.

When the caller already knows that the action is running (a mutation's `isPending`), pass `isPending`:
the dialog then only shows it, calls `onConfirm` without waiting and does not close itself; close it
when the action succeeds. `description` may be a node, or put a body of several paragraphs in the children.
`isConfirmDisabled` draws the confirm button disabled while the action is not yet allowed (a box still to
tick); the cancel button stays live.

A destructive action carries its weight in three props, so a product needs no "reason dialog" of its own:

<!-- prettier-ignore -->
```tsx
<ConfirmDialog
  isOpen={open}
  onOpenChange={setOpen}
  tone="danger"
  title={t.store.deleteTitle}
  description={t.store.deleteWarning}
  impact={t.store.deleteImpact(activeUsers)}
  reason="required"
  reasonMinLength={10}
  confirmText={store.name}
  confirmLabel={t.store.delete}
  onConfirm={(reason) => deleteStore.mutateAsync({ id, reason })}
/>
```

`impact` says what will be lost in the screen's words («۱۲ کاربر فعال قطع می‌شوند»), as a warning inside
the dialog's text. `reason` adds a field (`"optional"` or `"required"`; `reasonMinLength`, default 1;
`reasonLabel` renames «دلیل»); `onConfirm` receives it trimmed, `""` without one. `confirmText` is a
phrase the person types before the confirm is allowed (`confirmTextLabel` renames «برای تأیید، «…» را
بنویسید»); it is compared after folding the Arabic ي, ى and ك into ی and ک, Persian and Arabic digits into
digits, dropping half-spaces and repeated spaces, trimming, and ignoring Latin case. The fields live inside
the dialog, so a reason or a phrase is gone when it closes, and the next confirmation starts empty. Once
something is written a press outside no longer closes it; Escape and the cancel still do. Focus starts in the
reason field, else in the phrase field, else on the cancel (the least destructive control): never on the action.
The dialog is described (`aria-describedby`) by its `description`, its children and its `impact`, so they are read
when it opens. A dialog with any of the three is wider (`sm:max-w-md`).
A throw inside `onConfirm`, even a synchronous one, keeps the dialog open as a rejection does.

### `BottomSheet`

A sheet from the bottom edge for choices and short forms; from 640px up a centred dialog, as `Modal` is.

```tsx
<BottomSheet
  isOpen={open}
  onOpenChange={setOpen}
  title={t.checkout.paymentMethod}
  footer={
    <Button size="lg" onPress={pay}>
      {t.checkout.pay}
    </Button>
  }
>
  {methods}
</BottomSheet>
```

Closes with Escape, a backdrop tap, a drag down, the close button or the host's Back (the table in
«`useOverlayStack`»). A press on the backdrop is ignored for half a second after the content changes
height (the button the tap was meant for has moved, and the tap would land beside the sheet). While
`isBusy` is set, which a flow passes while its request runs, nothing closes it: not Back, not Escape,
not the close button. A sheet that moves money passes `isDismissable={false}`: the backdrop, a drag
down and Escape close nothing, the handle is not drawn, and only its own buttons, the close button and
the host's Back close it. `description` describes the sheet (`aria-describedby`). It keeps clear of the
safe areas; its height is at most 85% of the visual viewport, which shrinks when the on-screen keyboard
opens, so a field and the footer stay above the keyboard, and inside Telegram it also stays under
`--tg-viewport-stable-height`. Footer buttons fill the width on phones. `closeLabel` renames the close
button (default «بستن»), `className` lands on the sheet.

### `SidePanel`

The detail and the edit form of a row: a row of a list opens its side panel. On a desktop (`sm` and up) it is a
drawer from the inline-end edge, the left in a right-to-left page; on a phone it is the bottom sheet, with its
drag handle and its safe areas. The edge is read from the document direction, so a page with `dir="ltr"` opens
it from the right.

```tsx
<SidePanel
  isOpen={open}
  onOpenChange={setOpen}
  title={t.services.detailTitle}
  description={t.services.detailHint}
  size="md"
  footer={
    <>
      <Button variant="tertiary" onPress={() => setOpen(false)}>
        {t.common.close}
      </Button>
      <Button onPress={renew}>{t.services.renew}</Button>
    </>
  }
>
  {details}
</SidePanel>
```

`title`, optional `description` (also its accessible description), `children` (the body, which scrolls), `footer`
(the actions: the cancel first, the main action last; it stays under the body, so it is always in reach, and a
panel without one draws none) and `size` (`"sm"` 420 px, `"md"` 480 px, `"lg"` 560 px; a narrower screen takes
what it has). Controlled only: `isOpen` and `onOpenChange`.

It behaves like `Modal`. `isDismissable={false}` is for a form with unsaved input: the backdrop, a drag and
Escape close nothing, and only its own buttons (the close button, the footer) and the host's Back close it.
`isBusy` closes it by nothing, the close button and Back included, until the request is over. It registers as a layer
(`useRegisterOverlay`), so Telegram's Back button closes it as the top layer. A body that scrolls is a named,
focusable region, scrolling stays inside it (`overscroll-behavior: contain`) and the page behind does not move.

It is built on HeroUI's `Drawer`, as `BottomSheet` is, so both bottom sheets drag alike. Motion is a slide on `transform` and a fade on `opacity` of the backdrop, nothing else. Under
`prefers-reduced-motion: reduce` it fades in and out without travelling (`tokens.css`).

A good detail panel, read from the top: an identity block (who or what it is), small muted section labels over
the groups, a two-by-two grid of `StatCard` tiles for the figures, a labelled `UsageBar` for a quota, then the fields as a `KeyValueList` with a `CopyText` beside every id. The demo
page shows it.

### `KeyValueList`

```tsx
<KeyValueList
  items={[
    { label: t.wallet.balance, value: formatToman(balance), numeric: true },
    { label: t.services.id, value: serviceId, ltr: true },
  ]}
  layout="split"
/>
```

`layout` is `"split"` (label at the start, value at the end; a long value wraps under its label),
`"stacked"` (value under label, for long values) or `"grid"` (pairs in two columns from `sm` up, label
above value: the details of one record). `label` may be a node. `ltr` marks technical values; `numeric`
aligns digits. A row that exists only sometimes is `cond && { label, value }`: `false`, `null` and
`undefined` are skipped. `className` lands on the `<dl>`. Server-renderable.

### `Cover`

A 16:9 picture box that keeps its shape with or without the picture: no `src` (none yet, or none at
all) shows an accent-tinted placeholder with the `icon` of the kind of thing it stands for, so every
card in a grid is the same height.

```tsx
<Cover src={category.image_url} icon={<CategoryIcon />} />
```

### `CopyField`

A read-only value in a field that copies when pressed anywhere; always left to right. A long value is
cut in the middle, so its last eight characters stay visible and nothing overflows.

```tsx
<CopyField label={t.services.subscriptionLink} value={subscriptionUrl} />
```

It copies through `writeClipboard`, as `CopyButton` and `CopyText` do, so a web view without the
clipboard API (Telegram's) still copies. It says the result in place, never in a toast: «کپی شد» on the
field and in its own live region only when the value reached the clipboard; otherwise «کپی نشد», the text
is selected and a line under the field says to copy it by hand. Nothing closes. `onCopy(isCopied)` tells
the owner the result: a dialog that hands over a secret closes only on `true`. The button is named
by its content, «کپی …» and then the value, read once: what a person sees on it is in its name (WCAG 2.5.3),
so a voice-control user can say it. `children` sit under the
field (a QR button, a pager of several values).

`multiline` shows a value of several lines (a WireGuard profile) whole, in a box of its own, and
copies it whole.

### `MessageBar`

A chat's compact composer: one rounded row with an attach button (`leading`), a text box that grows up
to five lines and a round send button. On a desktop (a fine pointer) Enter sends and Shift+Enter breaks the line; on a phone (a coarse pointer, whose
keyboard has no Shift+Enter) Enter breaks the line and the send button sends, so two lines can be written. The
field is 44px tall on a coarse pointer. The text is yours
(`value`, `onValueChange`); `attachment` and `notice` sit above the row.

```tsx
<MessageBar
	label={t.tickets.composer.message}
	sendLabel={t.tickets.composer.send}
	value={text}
	onValueChange={setText}
	onSubmit={send}
	canSend={text.trim() !== ""}
	leading={attachButton}
/>
<MessageBar closedNote={t.tickets.thread.closedNotice} />
```

`closedNote` replaces the whole bar with that note when the conversation is over. Put it at the bottom
of a screen that fills the window.

### `SplitView`, `ConversationList`, `Conversation`

An inbox: tickets, a seller's chats, an order's notes. `SplitView` puts a list beside the chosen item,
and with `aside` a narrow pane about it; it fills the window below where it starts (inside `AppShell` or
not), so the page never scrolls and each pane does. Panes follow the frame's own width: one at a time
under 42rem (the detail over the list, with a way back that the browser's and the host's Back also
take), two from 42rem, three from 56rem; the aside opens in a `SidePanel` from the detail's header
where it has no room. `backHref` when the selection is in the address, `onBack` when it is in state.
`useSplitView` hands a detail of your own its `back` and `showAside`.

```tsx
<SplitView
	list={<ConversationList label={t.tickets} items={rows} selectedId={id} onSelect={open}
		onClearFilters={list.tableProps.onClearFilters} toolbar={toolbar} />}
	detail={ticket ? <Conversation key={ticket.id} title={ticket.subject} status={chip}
		messages={thread.data} composer={<MessageBar … />} /> : null}
	aside={ticket ? <Customer ticket={ticket} /> : null}
	onBack={() => setId(undefined)}
/>
```

`ConversationList` rows (`ConversationListItem`: `title`, `subject`, `excerpt`, `at`, `unread`, `status`,
`avatar`) are a single-selection list box: arrows, typing a name, Enter. `items` undefined is loading,
`isError` an error, `[]` with `onClearFilters` «موردی پیدا نشد», without it «گفتگویی نیست».
`Conversation` takes `ConversationMessage`s (`{ id, author: 'me' | 'them' | 'system', text, at, name,
attachments, state }`, oldest first): your own at the inline end, runs of one author joined, a line per
day, pictures as tiles and files as chips (`ConversationAttachment`), `sending` and `failed` with a retry.
Its `role="log"` opens at the latest, follows new messages at the end, holds still and counts them on a
button while older ones are read, and keeps the view in place when `onLoadOlder`'s messages arrive above.

### `SearchBox`

A search field for filtering a list (outside a form). The label names it for a screen reader; there is
no visible one. It reports every keystroke, so wait before searching on each of them yourself (the list
state's `searchProps` does), and `onSubmit(value)` on Enter.

```tsx
<SearchBox label={t.services.search} value={query} onChange={setQuery} />
```

The clear button and Escape empty it. HeroUI labels its clear button "Close"; ours says
«پاک کردن جست‌وجو».

### `FilterChips`

One of a few filters, always one chosen: a radio group drawn as chips that wrap on a narrow screen.
Arrow keys move between the chips and Space chooses.

```tsx
<FilterChips label={t.services.statusFilter} value={status} onChange={setStatus} options={[{ value: 'all', label: t.services.filters.all }]} />
```

### `OptionCards`

One of a few choices that need more than a word each (a package with its price, a payment method with
its fee): a radio group whose radios are tappable cards. `meta` is said at the end of the card.

```tsx
<OptionCards label={t.payments.method} value={method} onChange={setMethod} options={[{ value: 'wallet', title: t.payments.wallet, description: t.payments.walletHint, meta: price }]} />
```

`hideLabel` names the group for a screen reader only, when the screen has a heading for it; `isInvalid`
and a per-option `icon` and `isDisabled` exist too. A `description` may be a node (a sample drawn in a
font), and `className` lays the cards out some other way (`grid grid-cols-2`). In a `FormRoot` it takes a
`name` instead of `value` and `onChange`, like the other fields, and shows the form's message under the cards:

```tsx
<OptionCards name="plan" label={t.plan.label} options={plans} />
```

### `SortableList`

A short list (2 to 30 rows: the shop's payment gateways, the start-menu buttons) that a person puts in order
by dragging. It is controlled: it draws `items` in the order given and calls `onReorder` with every id in
the new order; it keeps no order of its own, so the owner saves the order and passes it back.

```tsx
<SortableList label={t.gateways.order} items={gateways} onReorder={saveOrder} />
```

`items` is `{ id, label, description? }[]`, `label` names the list for a screen reader, and `isDisabled`
(while saving) turns off dragging and the buttons. Four props, no more.

- **Drag.** A mouse or a finger drags a row by anywhere on it; the grip at its start is the drag handle for a
  keyboard and a screen reader (Enter to pick up, arrow keys or Tab to a place, Enter to drop, Escape to
  cancel). A line in the accent colour shows where the row will land.
- **Without dragging.** Every row has «بردن به بالا» and «بردن به پایین» buttons (WCAG 2.2, 2.5.7 Dragging
  Movements): the first row's up and the last row's down are disabled. Each button is named with its row
  («بردن زرین‌پال به بالا»), a polite line says where the row went, and focus stays on the pressed button
  (on the other one when the row reached the top or the bottom).
- **Targets and direction.** Every control is 44px (`size-11`); the layout is logical, so the grip sits at
  the start (the right) in Persian. The colours are tokens, and the focus ring is Nasim's.

What it follows in React Aria (`react-aria-components` 1.21.1 when it was written, read from `dist/private/`, and the skill's
`references/guides/dnd.md` «Reordering items» and `components/GridList.md` «Drag and drop»):

- `GridList` takes `dragAndDropHooks` from `useDragAndDrop`; the row is `GridListItem` with a `textValue`.
  `GridList.mjs` warns when a draggable item has no `<Button slot="drag">` and gives that button the
  keyboard and screen-reader drag (it sets `pointer-events: none` on it, so the row itself is the mouse and
  touch source). The list has no selection, so a press on a row never fights a drag.
- `useDragAndDrop` options used: `getItems` (what is dragged; a private type, so a drop in a text box or from
  another page does nothing), `acceptedDragTypes`, `onReorder` (React Aria's «between items only» drop:
  `e.keys` and `e.target.key` with `dropPosition` `before` or `after`), `renderDropIndicator` with
  `DropIndicator`, and `isDisabled`, which empties the row's drag props and disables the handle.
- React Aria's drag-and-drop announcements and the handle's name («کشیدن زرین‌پال») are English in
  `@react-aria/dnd`; the Persian ones are in `t.reactAria['@react-aria/dnd']`.

### `ScrollRegion`

Wraps content that can be wider than the screen, such as a table. It scrolls sideways, and only while
it does it becomes a focus stop with a name, because a keyboard can scroll only what it can focus. A child
that replaces the first one (a skeleton swapped for the table) is measured too. The content fades out on each
side that still hides more, so a cut column never reads as the table's end.

```tsx
<ScrollRegion label={t.content.tariff.table(name)}>
  <table>…</table>
</ScrollRegion>
```

### `Stepper`

Where the person is in a flow of a few steps (a renewal: options, method, confirm): a bar for the eye
and the same in words, «مرحله ۲ از ۴: روش پرداخت». The bar is decoration; the words are what a screen
reader gets. Move focus to the new step's heading yourself when the step changes.

```tsx
<Stepper steps={[t.renew.options, t.renew.method, t.renew.confirm]} current={1} />
```

### `Wizard`

```tsx
<Wizard steps={[{ title, content, validate }, …]} finishLabel={t.renew.pay} onFinish={pay} onCancel={close} />
```

A flow of a few steps: the `Stepper` above, one step's `content`, Back and the way on below. A step
with `validate` (sync or async, a form's `trigger()`) is left forward only when it answers true; the last
button runs `onFinish`, busy until it settles. The part holds the step, or the screen does with `step` and
`onStepChange`; `onCancel` puts a Back on the first step that leaves the flow. A new step takes the focus.
Past its first step the flow is a layer on the overlay stack, so the host's Back goes one step back
before it closes the sheet or dialog around it. Swap a `ResultState` in when it ends.

### `Summary`

```tsx
<Summary lines={[{ label, amount }, { label, code, amount, isDiscount: true }]} total={payable} note={…} />
```

What is about to be paid or was: lines through `formatAmount` (`unit` toman or rial), a discount drawn
with its minus at the reading start on a soft success pill, a `code` kept left to right, and the server's `total` set apart
on the accent's soft pair (`totalLabel`, «رایگان» at zero). The lines are a `KeyValueList`;
server-renderable.

### `LinkList`

```tsx
<LinkList title={t.profile.title} items={[{ label, description, icon, value, count, href }]} />
```

Rows a person presses to go somewhere (`href`, through the router) or do something (`onPress`): a lead
(`icon`, or `image`, a person's photo, `''` for the initial), a label and its line, an end (`value`,
`count` on an accent pill, quiet at zero) and a chevron that turns with the direction. `title` heads and
names the group; `hideZero`, `isLoading` (placeholder rows), `emptyText`; `layout="grid"` for tiles.

### `SearchPicker`

```tsx
<SearchPicker label={t.agents.user} search={(query, signal) => api.users({ query }, { signal })} onPick={setUser} />
```

A search box whose matches drop below as a listbox (React Aria's combo box): `search` is called 250 ms
after typing stops with a signal that aborts the stale request, or `items` are searched in place; Arabic
ي/ك, Persian digits and half-spaces are evened out first. A row is `{ id, label, description, image }`;
`onPick` gets it and the box empties; `exclude` leaves ids out. Says when it searches, finds nothing or
fails.

### `StatusChip`

A status as an icon and words on a soft tint: `tone` is `"success"`, `"warning"`, `"danger"`, `"info"` or
`"neutral"`, `label` is the status in words (the chip is never colour alone), `size` is `"sm"`, `"md"` or
`"lg"`. `icon` replaces the tone's icon (a clock for «waiting», an hourglass for «expired»). Plain markup, so
a Server Component can render it.

```tsx
<StatusChip tone="success" label={t.invoice.paid} />
// `icon` is any node: the app's own icon, from the icon set it already uses.
<StatusChip tone="neutral" label={t.invoice.expired} icon={<Hourglass />} size="sm" />
```

### `Notice`

An inline message (HeroUI's alert with its icon): `tone` is `"info"` (default), `"success"`, `"warning"`,
`"danger"` or `"neutral"`, with an optional `title`. Pass `role="alert"` for a failure that appears in answer
to an action and `role="status"` for good news.

```tsx
<Notice tone="warning" title={t.limits.title} role="status">
  {t.limits.body}
</Notice>
```

### `SectionCard`

A card with a titled header and a body: a `<section>` named by its own heading (`level` 2 by default, 3
inside another section), with `description`, `actions` at the far end of the header and a decorative
`icon`. A card with no header is `Card`. Server-renderable.

```tsx
<SectionCard title={t.destinations.title} description={t.destinations.hint} actions={<Button size="sm">{t.destinations.add}</Button>}>
  {rows}
</SectionCard>
```

### `StatCard`

A key figure: `label`, a tabular `value` (a number or an amount with its unit), a `hint` for its scope, a decorative
`icon` at the end of the label's line and a `footer` (anything else under it). Two optional slots make it a
KPI: `trend` (a `TrendChip`) sits at the end of the figure's line and drops under it when the figure is wide, and
`sparkline` (a `Sparkline`) is under the hint. A card without them is drawn as it always was. `as="h2"` makes the
label a heading when the tile titles a section. Server-renderable.

A pressable tile is a toggle: with `onPress` it is a button with `aria-pressed={isSelected}`, and `isSelected`
draws it with the accent's border, soft tint and a ticked ring. It is for a figure on a dashboard that narrows
what is drawn under it (the chart, the latest rows), and pressing it again shows everything. It does not
navigate: a figure that leads to a page carries a `Link` in its `footer`. Above a list the status filter is
`ListToolbar.Tabs` with counts (`ListPage`'s `tabs`), not a row of tiles. The button lies over the card and is
named by its label and value, so `as` still makes the label a heading and a `footer` may hold paragraphs (a link
in it stays pressable on its own).

```tsx
<StatCard label={t.sales.failed} value={formatNumber(failed)} isSelected={only === 'failed'} onPress={() => setOnly(only === 'failed' ? undefined : 'failed')} />
```

```tsx
<StatCard label={t.sales.title} value={formatToman(total)} hint={t.sales.period} />
<StatCard label={t.sales.title} value={formatToman(total)} hint={t.sales.period} trend={<TrendChip change={0.12} suffix={t.sales.vsLastMonth} />} sparkline={<Sparkline data={daily} summary={t.sales.sparkline} />} />
```

### `TrendChip`

The change against the previous period as a chip: an arrow, a sign and the percent («+۱۲٪», «−۳٫۴٪»), so colour is
never the only word, and a screen reader hears «افزایش ۱۲٪» or «کاهش ۳٫۴٪». `change` is a fraction (`0.12` is
+12%). Up is good by default (green, a rise); `isInverse` is for a metric where down is good (refunds, errors,
churn), which swaps the colours and keeps the arrow and the sign. A change that rounds to zero at one decimal is
flat (neutral, a dash, no sign), and so is one that cannot be computed (`NaN`, a previous period of zero), which
says «بدون مقایسه». `suffix` names what it is compared with, in the app's words, after the chip; `size` is `"sm"`
(default) or `"md"`. The signed number is left to right so the sign stays on the digits. The tints are
`StatusChip`'s, already held at 4.5:1. Server-renderable.

```tsx
<TrendChip change={(total - previous) / previous} suffix={t.sales.vsLastMonth} />
<TrendChip change={refundRate - lastRate} isInverse />
```

### `Sparkline`

A tiny line of a series, with no axes and no text: the shape only, beside the figure that carries the number.
`data` is the series, oldest first, and a `null` is a gap (no observation), drawn as a break in the line, never
as a zero; a point with no neighbour is a dot. `summary` is what a screen reader hears for the picture (the range
and the latest figure, in words): the SVG is a named image. `tone` is `"accent"`, `"success"` or `"info"`,
`variant` is `"area"` (default, a tint under the line) or `"line"`, and `className` sizes it (it is `h-10` and as
wide as its box, drawn with `preserveAspectRatio="none"` and strokes that keep their width). The latest value
has a dot. As in `ColumnChart` time runs from the left to the right whatever the page direction. With no value it
draws a baseline. Server-renderable.

```tsx
<Sparkline data={days.map((day) => (day.hasData ? day.count : null))} summary={t.sales.sparkline(min, max, last)} tone="success" />
```

### `SkeletonRows`, `TableSkeleton`, `PageSkeleton`

Loading shapes that keep the layout still while data arrives: list rows (`dense` for plain bars), a table
with a header and `rows` body rows, and a whole screen (`header`, `stats` tiles, `rows`). Each is one
`role="status"` with a visually hidden `label` (default «در حال بارگذاری»); the shapes are decoration and stop
shimmering under reduced motion. `TableSkeleton` takes `columns` (3 by default) to match the real table.

```tsx
<PageSkeleton stats={3} rows={4} label={t.dashboard.loading} />
```

### `OfflineBanner`, `useOnline`

A polite strip (`role="status"`) above the page while the connection is down and nothing visible while it is\nup; its live region stays in the page, empty, so the drop is announced (a region inserted with its words is often not read);
its words are Nasim's, or pass your own as the child. `useOnline()` is the same fact as a boolean (the
server says `true`).

```tsx
<OfflineBanner />
```

### `CopyButton`

All three copy parts take `onCopy(isCopied)`. `writeClipboard(text)` is the helper under them, for a copy of
your own: it resolves to `true` or `false` and never throws, tries the clipboard API and then the older
copy command, and gives the focus back to the control that asked. On a coarse pointer the button is 44px tall.

A button that copies `value` (its canonical form: Latin digits, no separators) and says so: its label
turns into `doneLabel` («کپی شد») for a moment and a polite live region announces it. Where the clipboard
API is refused (a Telegram WebView) it falls back to the older copy command. If that fails too, the button
shows a danger icon and a line under it, in words and as the live region, says «کپی نشد؛ مقدار را دستی
انتخاب و کپی کنید.»: the button selects nothing, so the value must be on the page beside it, and the failure
stays until the next press. `CopyField` is the field that shows the value and selects it for you when the
clipboard is refused; this is the button beside a value you show yourself (a card number grouped in fours,
a one-time secret).

```tsx
<CopyButton value={card} label={t.checkout.copyCard} />
```

### `CopyText`

An id, a link or a code with a small copy button beside it, in place of a separate «کپی آیدی» button: the value
is shown inline and the button, an icon, is named from `label` («کپی شناسه سرویس»). The feedback stays where the
press was: the icon becomes a check, the name does not change, and a polite live region says «کپی شد» (`doneLabel`
replaces it). Where the clipboard API is refused it uses the older copy command as `CopyButton` does; if that fails
too the button shows a danger icon and a line under the value says, in words and as the live region, that the value
must be selected and copied by hand, until the next press.

```tsx
<CopyText value={service.id} label={t.services.id} isLtr />
<CopyText value={service.link} label={t.services.link} isLtr>
  {shortLink}
</CopyText>
```

`isLtr` is for ids, links and codes: the value is `dir="ltr"`, monospace and not translated by a browser. Without
it the value takes the page direction. `children` is what is shown when that is not the value itself (a shortened
id); `value` is always what is copied. It is inline, so it sits in a `KeyValueList` cell, a table cell or a line
of text, and a press on its button never reaches the row around it: it is safe in a row that opens a `SidePanel`
on a press. `CopyField` is the whole field for a value to hand over; `CopyButton` is a labelled button beside a
value you draw yourself.

### `BankCard`

A card number drawn as a bank card, for a card-to-card payment method: the digits in four left-to-right groups
(real spaces between them, so a selection reads as a number), the holder, the bank's name and a tone to match,
and a button that copies the digits without separators. It validates nothing; it only draws.

```tsx
<BankCard number={method.cardNumber} holder={method.holder} />
<BankCard number={method.cardNumber} isMasked />
<BankCard number={method.cardNumber} size="compact" />
```

`number` is the card number in any digit script (Persian and Arabic digits are read, spaces, dashes and
zero-width joiners are ignored); a length other than 16 is grouped by fours all the same. The bank comes from
the first six digits (a table of Iranian BINs, public Shetab data, merged banks under their historic prefixes)
and its name is Nasim's own word (`t.bank`); `bank` replaces the name with the app's own, and a prefix not in the
table draws a neutral graphite card named «کارت بانکی». The tone is a loose nod to the bank's colour, not its logo.
`holder` is shown when given.

`isMasked` shows only the last four digits (`•••• •••• •••• 7893`): the other twelve never reach the page, the
group is named «کارت بانک ملی ایران، پایان ۷۸۹۳», and the bullets are hidden from a screen reader. The mask is for
the eyes: the copy button still copies the whole number, because the app handed it over. A number that is not
all digits (`603799******7893`, as an API masks it) is drawn as it is, with a bullet for each star, and has no
copy button, since there is nothing real to copy.

`size="compact"` is for a table cell: one line with a small swatch in the card's tone, the number grouped, and a
copy icon (it is a `CopyText`), with no holder and no face. A press on a copy button never reaches a row that
opens on a press. The copy says «کپی شد» in a live region and, when the clipboard is refused, says in words that
the number must be copied by hand, as `CopyButton` does.

The tones are tokens (`--card-<tone>-from` and `-to` for `blue`, `teal`, `green`, `orange`, `red`, `wine`, `purple`
and `graphite`, light and dark, and `--card-foreground` and `--card-foreground-muted` for the text on them). The
test holds 4.5:1 for both texts over the whole face, the middle and the card's own shine, in both themes.

`isCopyHidden` draws no copy button, in both sizes, for a screen with its own labelled ones beside the card.

### `UsageBar`

How much of an allowance is used: data, days, seats, anything metered. A label and the figures on one line over a
thin bar; it is HeroUI's `Meter`, so it is a `meter` for assistive technology (`aria-valuemin`, `aria-valuemax`,
`aria-valuenow`, `aria-valuetext`). The figures are the app's words: it formats bytes or days and passes them as
`valueText`, and that text is the meter's `aria-valuetext` too.

```tsx
<UsageBar label={t.usage.data} used={usedBytes} total={planBytes} valueText={t.usage.of(formatBytes(usedBytes), formatBytes(planBytes))} />
<UsageBar label={t.usage.data} used={usedBytes} total={null} valueText={formatBytes(usedBytes)} size="compact" />
```

`label` names the meter and is on screen (`size="compact"` keeps it for a screen reader only), `used` and `total` are
numbers in the same unit, `valueText`, `warningAt` (default 80) and `dangerAt` (default 100) are percents of the
total. From `warningAt` the bar turns to the warning colour, from `dangerAt` to the danger one, and the value text
gets an icon and, for a screen reader, words after the app's text («، نزدیک به سقف», «، به سقف رسیده»), so the status
is never colour alone. When more is used than there is, the bar is full and `aria-valuenow` stops at the total.

`total={null}` is unlimited: a full bar in a neutral colour, an `∞` after the value text, «، نامحدود» for a screen
reader, and no thresholds. A `total` of `0` is an empty bar until something is used and danger once it is.

`size` is `"regular"` (a label over the bar, the figures at the end of that line) or `"compact"` (one line: a thin
bar with the figures beside it, for a table cell). Every fill colour is a token held at 3:1 on the track and on the
surfaces in both themes, and `tabular-nums` keeps the figures from jumping.

### `ImageViewer`

A viewer for a receipt photo or a PDF, full screen in a `Modal` (`size="full"`): the admin approves a payment from
the picture, so it must be possible to read the small print.

```tsx
<ImageViewer isOpen={open} onOpenChange={setOpen} src={receipt.url} title={t.receipts.title(receipt.id)} downloadHref={receipt.url} downloadName={receipt.fileName} />
<ImageViewer isOpen={open} onOpenChange={setOpen} type="pdf" src={receipt.url} title={t.receipts.title(receipt.id)} onDownload={download} />
```

`title` names the dialog and is its heading, `alt` describes the picture when that says more (it defaults to the
title), `src` is the file's address and `type` is `"image"` (the default) or `"pdf"`. The download is the app's:
`downloadHref` makes the button a link to the file (`download` carries `downloadName`), `onDownload` calls the
app's own function (a signed address it fetches first), and with neither there is no download button.
`isOpen` and `onOpenChange` control it; it registers as a layer, so Telegram's Back and Escape close it.

For a picture, a toolbar has «بزرگ‌نمایی», «کوچک‌نمایی» (with the level, «۱۵۰٪», between them), «چرخاندن»,
«بازنشانی نما» and the download. From the fit (100%) to 500%; zoom out stops at the fit and zoom in at the
largest, and the two buttons say `aria-disabled` instead of being disabled, so the keyboard does not fall out of the
dialog. The same works by

- **Keys** (from the stage or any control, with no control, meta or alt key, and by key code as well as by letter,
  so the Persian layout works): `+` and `-` zoom, `0` resets, `R` rotates a quarter turn, `Escape` closes, and
  the arrow keys pan a zoomed picture from the stage, the keyboard's way to move a drag.
- **The wheel**, towards the pointer (a trackpad pinch arrives as a wheel with the control key), without moving the
  page behind.
- **Fingers and the mouse**: a drag pans a zoomed picture, never further than it overflows the stage; two fingers
  pinch (and pan together); a double click zooms in and, when zoomed, back out.

A picture turned on its side is fitted into the stage, and the level shown stays relative to that fit. Reset
turns it upright the short way round. The picture moves on `transform` alone, with a short transition for a
button or a key and none while a finger is on it or under `prefers-reduced-motion`; the stage is
`touch-action: none` and `overscroll-behavior: contain`. A new `src` starts over.

It says «در حال بارگذاری» (a status that stays in the viewer, so a retry is heard again) until the picture is there, with the controls held, and, if the file cannot be
shown, «نمایش فایل انجام نشد» with a retry (an alert); the download and the close button still work then, so the
file can be had. With `type="pdf"` the document is an `<object>` in the browser's own viewer, with no zoom or
rotate of ours, and where the browser cannot show a PDF the object's fallback says so and links the file (the
app's `downloadHref`, or `src`). The stage and its bar are dark in both themes (`--viewer-background`,
`--viewer-foreground`, `--viewer-muted`, held at 4.5:1), since a receipt reads best on dark.

### `Collapsible`

Advanced or rarely used options in a native `<details>`: the `title` says what is inside before it opens,
`description` is one line under it, `defaultOpen` starts it open. Keyboard and screen readers work with no
client JavaScript. Server-renderable.

```tsx
<Collapsible title={t.limits.advanced} description={t.limits.advancedHint}>
  {fields}
</Collapsible>
```

### `AppShell`

The frame of a dashboard: a sidebar from `lg` up (240px, quiet: a tint for the current page and a small bar at
its start), a sticky bar with a menu button that opens the same navigation in a drawer below it, `banner` above
the page and the page itself in `<main id="main">`. The navigation is a [`SideNav`](#sidenav): it marks the page
on screen from the address, or takes `isCurrent` from the app (Nasim imports no router); links navigate through
`NasimApp`'s router. The bar, the phone drawer and the page clear the
safe areas, and the page's last row clears `--nasim-bottom-bar`, so the same shell serves the Telegram Mini App.
The drawer is a layer on the same core as the dialogs: Back closes it. It also closes when the page changes from
anywhere (a Nasim link in the footer, Back or Forward, and in Next any change of the pathname, an app's redirect
included), with nothing for the app to wire.

`tabs` adds a tab bar along the bottom of a phone (below `lg`) for the three to five places people go most, as
Material 3's navigation bar and Apple's tab bars keep it: every item has an icon and a label that is always shown,
and the drawer keeps the whole navigation. Items are `{ href, label, icon, isCurrent }`; mark the section of the page
on screen as current, not only its exact address. Each is 56px tall, the current one is `aria-current="page"` with a
soft accent pill behind its icon, and the bar clears the home indicator and the side insets. It publishes its height as
`--nasim-bottom-bar` (as `useBottomBar` does), so the page's last row, toasts and an open `ActionBar` stand above it.

```tsx
<AppShell
  brand={<Logo />}
  navLabel={t.nav.label}
  nav={groups}
  tabs={[
    { href: '/', label: t.nav.home, icon: <HomeIcon />, isCurrent: section === 'home' },
    { href: '/orders', label: t.nav.orders, icon: <OrdersIcon />, isCurrent: section === 'orders' },
  ]}
>
  {children}
</AppShell>
```

```tsx
<AppShell brand={<Logo />} navLabel={t.nav.label} nav={items.map((item) => ({ href: item.href, label: item.label, icon: <item.Icon />, isCurrent: item.href === current }))} topbar={<ThemeToggle lightLabel={t.theme.light} darkLabel={t.theme.dark} />} sidebarFooter={<Attribution />} banner={<OfflineBanner />}>
  {children}
</AppShell>
```

`nav` is a flat list or a list of groups, `{ id, label, items }`: each group is a labelled list (a `group` named
by its label, the label a small muted line above it) and a group with no items is left out, label and all. A
flat list draws as before.

An entry with `items` holds pages of its own: it opens them in place, one level deep, and is open by itself on
one of them (see `SideNav`). `isCollapsible` adds a button to the bar, from `lg` up, that folds the sidebar
into a 64px rail of icons and back; the choice is kept on the device (`localStorage`, `nasim-sidebar`). In the
rail `brandMark` stands in for `brand` (without it the brand is drawn, cut to the rail) and `railFooter` for
`sidebarFooter` (without it the rail has no footer).

`isNavFilterable` adds `SideNav`'s filter box to the sidebar and the drawer. The drawer comes in from the side
the page starts at (the right in Persian, the left left to right), shades the edge of its list that hides more,
and on a screen too short for the list and the footer scrolls whole. The bar stays one row: the `topbar` keeps
its width and a `Breadcrumbs` trail folds. A full-height view under the bar subtracts `--nasim-header-height`
(on `<html>`), `--nasim-main-pad-top` and `--nasim-main-pad-bottom` (on the shell's root).

```tsx
<AppShell
  brand={<Logo />}
  brandMark={<LogoMark />}
  navLabel={t.nav.label}
  nav={[
    { href: '/admin', label: t.nav.home, icon: <HomeIcon /> },
    {
      href: '/admin/sources',
      label: t.nav.sources,
      icon: <ServerIcon />,
      items: [
        { href: '/admin/sources/panels', label: t.nav.panels },
        { href: '/admin/sources/dns', label: t.nav.dns },
      ],
    },
  ]}
  isCollapsible
>
  {children}
</AppShell>
```

`badge` on an item is the number of things waiting there: a pill at the item's end, `۹۹+` above 99, nothing for
zero or for no number. The pill is hidden from a screen reader and the link keeps its plain name (so the name
holds the text a sighted person reads, WCAG 2.5.3); `badgeLabel(count)`, the phrase the app passes (the count
arrives in Persian digits) or Nasim's «۳ مورد در انتظار», is the link's description, read after the name, so the
number is never only a shape.

`header` is the start of the bar, next to the menu button: a `Breadcrumbs` trail or a title. It takes the room
there is and shrinks (`min-w-0`) before it pushes `topbar`, the bar's end (page actions), off the screen. Without
`header` the bar shows the brand on a phone, as before; with it, the brand stays in the sidebar and the drawer.
The bar sticks to the top, grows by the top inset and pads by the side insets (`px-page`), and publishes its
height as `--nasim-header-height` on `<html>`, which `tokens.css` turns into `scroll-padding-top`: a focused
element, an anchor, a scrolled-to row stops below the bar instead of under it.

`contentWidth` is `"contained"` (default: the page is capped at `max-w-7xl` and centred) or `"full"`: the page
takes the whole width beside the sidebar, for tables and lists on a wide screen. Pages may still cap
themselves.

```tsx
<AppShell
  brand={<Logo />}
  navLabel={t.nav.label}
  nav={[
    {
      id: 'daily',
      label: t.nav.daily,
      items: [
        { href: '/', label: t.nav.home, isCurrent: true },
        { href: '/review', label: t.nav.review, badge: waiting },
      ],
    },
    { id: 'system', label: t.nav.system, items: [{ href: '/settings', label: t.nav.settings }] },
  ]}
  header={
    <Breadcrumbs
      items={[
        { id: 'home', label: t.nav.home, href: '/' },
        { id: 'review', label: t.nav.review },
      ]}
    />
  }
  topbar={<ThemeToggle lightLabel={t.theme.light} darkLabel={t.theme.dark} />}
  sidebarFooter={<AccountMenu name={me.name} description={t.role.owner} items={accountItems} onAction={onAccountAction} />}
  contentWidth="full"
>
  {children}
</AppShell>
```

`tabsVariant="notch"` draws the same `tabs` as a floating bar of icons, each named for a screen reader, with a
bubble that slides along a notch to the page on screen and rests on the middle tab on a page of none.
`navDensity="comfortable"` is a wider sidebar with taller entries and each icon on a tile.

### `SideNav`

The navigation of `AppShell`, on its own: a `<nav>` named by `label` that goes wherever a list of pages is
needed without the shell (a settings area beside its content, a second column, another product's own frame).
`items` is a flat list or a list of groups, as `AppShell`'s `nav`; an item is
`{ href, label, icon?, badge?, isCurrent?, items? }`.

- **Pages under an entry.** An entry with `items` is a button (`aria-expanded`, `aria-controls`), never a link:
  it opens its pages in place and shuts them again. One level, on purpose: a third level belongs on the page
  (`NavTabs`). It opens by itself while one of its pages is on screen, and shut it still reads in the text
  colour, so the person sees where they are. Its own `href` is not a destination; it only says which addresses
  are its own.
- **The page on screen.** With no `isCurrent` anywhere the address decides: the entry whose `href` the path
  starts with, the longest one when several do, and an address other entries live under (`/admin` beside
  `/admin/users`) only on that page exactly. In Next the pathname comes from `NasimApp`; elsewhere from the
  browser, so a server render marks nothing. Once any entry carries `isCurrent` (true or false), the app
  decides for all of them.
- **A rail.** `isCollapsed` draws 64px of icons: each link keeps its name for a screen reader and shows it in a
  tooltip, an entry without an icon shows the first letter of its name, a count becomes a dot (the
  description still says how many), an entry with pages opens them in a menu beside it, and group headings
  give way to a short rule.
- `badge` and `badgeLabel(count)` are `AppShell`'s; `density="comfortable"` is its `navDensity`;
  `onNavigate` runs when a link is pressed (a drawer closes itself with it).
- **A filter.** `isFilterable` puts a search box above the entries (not in the rail) that keeps those whose
  words hold what is typed, the pages under an entry included; Escape empties it. `AppShell`'s
  `isNavFilterable` turns it on in the sidebar and the drawer.

```tsx
<div className="grid gap-6 md:grid-cols-[14rem_1fr]">
  <SideNav label={t.settings.sections} items={sections} />
  <SectionCard title={t.settings.general}>{children}</SectionCard>
</div>
```

### `AccountMenu`

The signed-in person as one button: a photo or the first letter of the name (`avatarSrc` loads the photo; the
letter stands in until it has, and without one), the `name` and a line under it (`description`: a role, an
email) that shrink with an ellipsis, and a chevron. It opens a menu of `items`, each `{ id, label, href?, icon?,
tone? }`: an item with `href` is a link that goes through `NasimApp`'s router, one without it calls
`onAction(id)`; `tone: 'danger'` tints an item and moves it to the end behind a separator, whatever its place in
the list. The menu is named after the button, so the screen reader hears the person and then «منو». It fills the
width it is given and opens above (`placement` is React Aria's: `"top start"` by default, `"bottom end"` for a
bar), the width of the button at least. It is meant for `AppShell`'s `sidebarFooter`, which the phone's drawer
shows too.

```tsx
<AccountMenu
  name={me.name}
  description={t.role.owner}
  avatarSrc={me.photoUrl}
  items={[
    { id: 'security', label: t.account.security, href: '/security', icon: <LockIcon /> },
    { id: 'logout', label: t.account.logout, tone: 'danger' },
  ]}
  onAction={(id) => id === 'logout' && logout()}
/>
```

### `StaticTable`

Read-only rows for a page that is text, not a tool (a bank list, a comparison of methods): plain markup in
HeroUI's table skin, so a Server Component draws it with no client JavaScript. `caption` names the table and
the region that scrolls it (the region takes focus, so a keyboard user can scroll a wide table), `columns`
are the headings, and each of `rows` is `{ id, cells }` with one cell per column; the first cell of a row is
its header. `className` lands on the `<table>` (a `min-w-[36rem]` keeps a wide table from squeezing). A column
the server sorts by is `{ header, href, sort? }` (type `StaticSortColumn`): its heading is a link to the list
in the next order (`listHref` builds it), and the `<th>` says `aria-sort` (`none` while another column orders
the rows). A heading can also be `{ header, dir?, align? }` (type `StaticColumn`): `dir: 'ltr'` reads a column of
addresses or ids left to right with Latin digits, `align: 'end'` lines up figures. A list a person works through
is `DataTable`.

```tsx
<StaticTable caption={t.banks.caption} columns={[t.banks.bank, t.banks.status]} rows={banks.map((bank) => ({ id: bank.code, cells: [bank.name, <StatusChip tone="info" label={bank.status} />] }))} className="min-w-[22rem]" />
```

### `ColumnChart`, `BarTable`

Charts in plain SVG and HTML, no chart library, written so that no number is only a picture. `ColumnChart`
draws one bar per `points` entry (`{ key, label, value, tooltip }`): `value` is only the bar's height, the
exact figure is `tooltip` (SVG `<title>`) and a data table behind a disclosure (`table`: `showLabel`, `label`,
`columns`, `rows` whose first cell is the row header). `summary` is what a screen reader hears for the
picture (the range, the busy days, the peak); `showSummary` writes it under the title, `note` explains the
scaling, `tone` is `"accent"`, `"success"` or `"info"`, and `empty` replaces the plot when no value is above
zero. The plot is left to right whatever the page direction, with the first and last label at its ends.
`BarTable` is a table that is also a chart: each row of `rows` (`{ key, label, value, cells }`) has its label,
a bar in proportion to `value` and its exact `cells`; `hideTitle` keeps the title for screen readers only,
`barFrom="sm"` drops the bars on a phone, `regionLabel` names the scrolling region. Both are
server-renderable and take `data-testid` (the chart's table and summary add `-table` and `-summary`).

```tsx
<ColumnChart data-testid="daily" title={t.sales.daily} summary={summaryText} points={days.map((day) => ({ key: day.id, label: day.short, value: day.count, tooltip: `${day.full}: ${day.count}` }))} empty={t.sales.noData} table={{ showLabel: t.sales.showTable, label: t.sales.tableLabel, columns: [t.sales.day, t.sales.count], rows: days.map((day) => ({ key: day.id, cells: [day.full, day.count] })) }} />
<BarTable title={t.sales.byCard} labelHeader={t.sales.card} valueHeaders={[t.sales.count, t.sales.amount]} rows={cards.map((card) => ({ key: card.id, label: card.name, value: card.rial, cells: [card.count, card.amount] }))} empty={t.sales.noData} />
```

A `ColumnChart` point's `value` may be `null`: a missing figure, drawn hatched and out of the scale, which its
`tooltip` says in words.

### `AreaChart`

A time series in plain SVG and HTML, one or two series, with no chart library and no number that is only a
picture. `title` captions it and `summary` is what a screen reader hears for the plot (the range, the peak, the
latest figure; `showSummary` writes it under the title too). `ticks` are the steps of time, oldest first, each
`{ key, label, title }`: `label` is the short word on the axis (an empty one leaves that step unlabelled, so the
screen picks which days to name and none collide) and `title` is the step in full, the tooltip's heading and the
table's row header. `series` is one `{ key, label, points, tone? }` or two, each point `{ value, text }`: `value` is
only the height (a `null` is a gap, never a zero) and `text` the exact figure («۱٬۲۰۰٬۰۰۰ تومان»), so the figures
are the screen's own words and no formatter function crosses the server boundary. The second series is drawn
dashed and in the neutral tone (the previous period), and two series get a legend, so they differ by more than
colour. `yTicks` (`{ value, label }`) draw gridlines and their labels in the app's units; zero is always the
baseline, so the chart starts at zero. `empty` replaces the plot when no value is above zero, `note` explains the
scaling, `size` is `"md"` or `"lg"`.

The latest point of every series wears a dot. The plot is one focus stop: hover or touch picks the nearest step,
and the arrow keys, Home and End move between steps (Escape closes), showing a tooltip with the step's title and
the exact figures and a cursor line. A keyboard move is also announced politely, and the plot is described by a
hint of the keys. `table` (`showLabel`, `label`, `stepHeader`) is required: every figure is also a table behind a
disclosure, built from `ticks` and `series`. As in `ColumnChart` the plot is left to right whatever the page
direction (the arrow keys follow the picture), with the first label at the left end. It draws gridlines and a
muted axis, a dashed hover cursor and a legend at the top. A client component.

```tsx
<AreaChart
  data-testid="daily"
  title={t.sales.daily}
  summary={summaryText}
  showSummary
  ticks={days.map((day) => ({ key: day.id, label: day.axis, title: day.full }))}
  series={[
    { key: 'now', label: t.sales.thisMonth, points: days.map((day) => ({ value: day.total, text: formatToman(day.total) })) },
    { key: 'before', label: t.sales.lastMonth, points: before.map((day) => ({ value: day.total, text: formatToman(day.total) })) },
  ]}
  yTicks={[0, 2e6, 4e6].map((value) => ({ value, label: axisLabel(value) }))}
  empty={t.sales.noData}
  table={{ showLabel: t.sales.showTable, label: t.sales.tableLabel, stepHeader: t.sales.day }}
/>
```

### List state (`@nyxon/nasim/list`)

A list's search, filters, sort and page as one state, so a screen stops wiring a `value` and an `onChange`
per control and stops writing "back to page 1" in every handler. It is its own entry, `@nyxon/nasim/list`,
so a page without a list never loads it. Nothing here imports a router.

- `useListState(options)` keeps the state in React; `useListUrlState(options)` keeps the same state in the
  address, so reload, Back, Forward and a shared link bring the list back. Both return a `ListState`.
- `options` (type `ListOptions`): `pageSize` (default 20), `pageSizes`, `sort` (the default order),
  `sortable` (the columns an address may sort by), `filters` (`{ id: allowedValues | null }`, `null` for any
  value), `paging` (`"pages"`, or `"cursor"` for an API that answers a next cursor and no total), `prefix`.
  `searchDelay` (type `ListSearchOptions`): how long the search waits after the last letter, 300 ms by
  default, `0` for none. `useListState` takes `initial` (an address's search); `useListUrlState` takes
  `initial` and `navigate`.
- The rule lives in one place: a change of the search, a filter, the sort or the page size goes back to the
  first page (and drops the cursors of a cursor list); a page change keeps the rest.
- What it returns: `params` (`ListParams`: `q`, `filters`, `sort`, `page`, `size`, `cursor`, `cursors`), what a
  data hook needs and the key of its cache; `isReady` (see «Server rendering»); `isFiltered`; the actions
  `setQuery` (at once), `setFilter(id, values)`,
  `clearFilters()` (the search stays), `clearAll()` (the search too), `setSort`, `setPage`, `setPageSize`,
  `next(cursor)`, `previous()`, `change(listChange)`. Each change is written onto the params as they are by
  then, so two in one tick (the search cleared, then the filters) both land. And props for the existing
  parts, to spread:
  `searchProps` (`ListToolbar.Search`, `SearchBox`: the box shows each letter at once, `params.q` and the
  address follow after `searchDelay`, at once on Enter or when the box is cleared, so a request and a write
  wait for the pause), `sortProps` (`ListToolbar.Sort`), `filterProps(id)` (a
  group of `ListToolbar.Filters`), `choiceProps(id, all?)` (one value of a filter: `ListToolbar.Tabs`,
  `FilterChips`; `all`, default `"all"`, is the tab that is no filter), `tableProps` (`sortDescriptor`,
  `onSortChange`, and `onClearFilters` while the list is narrowed, for `DataTable`), and
  `paginationProps(meta)`, `DataTable`'s `pagination` from what the request answered (type `ListMeta`:
  `{ total }`, `{ pageCount }` or `{ next, isFetching? }`, the next cursor). Every part still works without
  it. `useLocalList` defers its params (`useDeferredValue`), so a long list in memory never holds up a letter.

**In the address.** Names are short and stable: `q`, `sort` (`sort=amount`, a minus for descending:
`sort=-amount`), `page`, `size`, `cursor` (repeated, the cursors followed), and each filter by its id, one
param per value (`status=active&server=de1&server=nl1`). A default is left out of the address, and so is
page 1. A param that is unknown, malformed, or names a column or a value the options do not allow is
ignored, never thrown on. Typing in the search replaces the history entry (no entry per letter); a page, a
filter, a sort or a size is an entry of its own, which Back undoes. Params that are not the list's own (a
tab, another list) are kept. Two lists on one page keep apart by `prefix`: with `prefix: 'u'` the names are
`u.q`, `u.page`, `u.status`.

**Server rendering.** `useListUrlState` reads the address on the first render of a fresh client mount (a
client-side navigation into the screen, a client-only app), so a data hook asks for the right page once.
While hydrating it renders the params of `initial`, as the server did, so hydration matches; pass a Next
page's `searchParams` (or the request's search). Without `initial` the server and the hydrating render can
only draw the defaults: `isReady` is false until the list has read the address, so pass it as the query's
`enabled` and the defaults are never fetched. It writes with the History
API, which Next's App Router follows by itself (`useSearchParams` sees it). A router that must be told is
given as `navigate(href, { replace })` (React Router's `navigate`, or Next's `router.push` when a Server
Component must render again); the list shows what was asked until the router has written the address. A
link followed through the router (`NasimApp`'s) is heard through the Navigation API where the
browser has it, and through `popstate`.

**Pure helpers**, safe in a Server Component (no hooks): `parseListParams`, `listHref`, `listSearch`,
`changeList`, `toggleSort`, `isListFiltered`. `parseListParams(search, options)` reads a search
(a string, `URLSearchParams` or a `searchParams` record, type `ListSearch`) into `ListParams`;
`listHref(search, change, options, pathname?)` is the link to the same list with one change (type
`ListChange`: the next page, a sort, a filter off), with the reset rule applied; `listSearch(params, options,
base?)` writes params back; `changeList`, `toggleSort(current, column)` (the same column flips, another
starts ascending) and `isListFiltered(params)`. A range filter (a date range, an amount range) is one
value, with three helpers, `rangeValue`, `readRange` and `inRange`: `rangeValue(from, to)` writes it
(«1000..», an open end is empty), `readRange(value)` reads its two ends back (type `FilterRange`) and
`inRange(value, range)` says whether a row falls in it, both ends included (a timestamp, a `Date` or
milliseconds counts on the device's own day, not its UTC one).

**A list held in memory.** `useLocalList` (`useLocalList(rows, params, options?)`, or `localList`, the same without a hook)
searches, filters, sorts and slices rows by the params and returns `{ rows, total, matching }`.
`searchText(row)` is what a search looks in (every string and number field by default; ی and ک in their
Arabic forms and Latin case never decide a match), `filterValue(row, id)` what a filter compares (the
row's field of that id by default; an array matches when one value does), `compare(a, b, column)` the
order (numbers by size, words in Persian order by default). Declare the callbacks outside the screen so the
answer is kept between renders.

One complete screen, the state in the address and the data from a TanStack Query hook:

```tsx
const LIST: ListOptions = {
  pageSize: 20,
  pageSizes: [10, 20, 50],
  sort: { column: 'createdAt', direction: 'descending' },
  sortable: ['createdAt', 'amount'],
  filters: { status: ['active', 'expired'], server: null },
};

export function Users({ searchParams }: { searchParams: ListSearch }) {
  const list = useListUrlState({ ...LIST, initial: searchParams });
  // isReady is always true here (initial is given); a screen without initial needs it.
  const q = useQuery({ queryKey: ['users', list.params], queryFn: () => fetchUsers(list.params), enabled: list.isReady });
  return (
    <>
      <ListToolbar label={t.users.filters}>
        <ListToolbar.Search label={t.users.search} {...list.searchProps} />
        <ListToolbar.Tabs label={t.users.statuses} items={statusTabs} {...list.choiceProps('status')} />
        <ListToolbar.Filters onClearAll={list.clearFilters} groups={[{ id: 'server', label: t.users.server, options: servers, ...list.filterProps('server') }]} />
        <ListToolbar.Sort options={sortable} {...list.sortProps} />
      </ListToolbar>
      <DataTable ariaLabel={t.users.title} columns={columns} rows={q.data?.items} getRowId={(user) => user.id} status={q.isPending ? 'loading' : q.isError ? 'error' : 'ready'} isRefreshing={q.isFetching} onRetry={() => void q.refetch()} cards="md" {...list.tableProps} pagination={list.paginationProps({ total: q.data?.total ?? 0 })} />
    </>
  );
}
```

A cursor API passes `paging: 'cursor'`, sends `list.params.cursor` and gives
`list.paginationProps({ next: q.data?.nextCursor })`.

The same list rendered on the server, with no client state: the params come from `searchParams`, every
control is a link built by `listHref`, and it pages and sorts without JavaScript. `StaticTable` takes a
sortable column as `{ header, href, sort }` and `Pager` takes `previousHref` and `nextHref`, all strings, so
they cross the server boundary; through `NasimApp`'s router a click still navigates without a page
load.

```tsx
export default async function Page({ searchParams }: { searchParams: Promise<ListSearch> }) {
  const search = await searchParams;
  const params = parseListParams(search, LIST);
  const { items, total } = await listUsers(params);
  const href = (change: ListChange) => listHref(search, change, LIST, '/users');
  const column = (id: string, header: string) => ({
    header,
    href: href({ sort: toggleSort(params.sort, id) }),
    sort: params.sort?.column === id ? params.sort.direction : undefined,
  });
  return (
    <>
      <StaticTable caption={t.users.title} columns={[column('name', t.users.name), column('amount', t.users.amount)]} rows={items.map((user) => ({ id: user.id, cells: [user.name, user.amount] }))} />
      <Pager page={params.page} pageCount={Math.ceil(total / params.size)} previousHref={href({ page: params.page - 1 })} nextHref={href({ page: params.page + 1 })} />
    </>
  );
}
```

A client `DataTable` does the same with `pagination.pageHref(page)` and `sortHref(column)`, both functions,
for a table drawn in a client component.

### `ListPage`

A whole list screen in one tag, bound to one list state: `ListToolbar` (a search, `tabs` with counts,
`filters` including date and amount ranges, the sort menu built from the sortable `columns`, a refresh
when `refetch` is given, the primary action in `actions`), an optional `summary` line of figures,
`DataTable` with every state and its pager, and `ActionBar` when `bulk` is given (which turns selection
on; `maxSelected` caps it). A TanStack Query result is spread as it is (`isPending`, `isError`,
`isFetching`, `refetch`, `dataUpdatedAt`), with `rows` and `total` from the answer. «No match» with
«پاک کردن فیلترها» is decided by the list state. The screen keeps its `PageHeader`, the `SidePanel` a row
opens (`onRowAction`) and its dialogs.

```tsx
<ListPage list={list} label={t.users.title} columns={columns} {...query} rows={query.data?.items} total={query.data?.total} tabs={statusTabs} bulk={({ ids }) => <ActionBar.Action label={t.users.block} onPress={() => block(ids)} />} onRowAction={open} />
```

### `DataTable`, `Pager`

A table on React Aria's grid (keyboard navigation, right to left), written for a list a person pages through.
`columns` are `{ id, header, cell, align?, isRowHeader?, allowsSorting?, className? }` (`align: "end"` for
amounts; exactly one column is the `isRowHeader`, the first when none is marked), `rows` and `getRowId` give the rows, `ariaLabel` names it.
A column also takes `dir` (`"ltr"` for ids, usernames, addresses and links in a right-to-left table: they read
left to right with Latin digits, in the table, its cards and `StaticTable`, aligned as `align` says), `width`
and `minWidth` (CSS lengths; without them a column keeps the widest width it has had, so paging never makes
the columns jump) and `priority` (`"high"`, `"medium"`, `"low"`): with `fit="drop"` a table wider than its
frame leaves out its `low`, then `medium` columns, from the last, instead of scrolling. The header stays in
view while the page scrolls, under the app's top bar (the scroller's `scroll-padding-top`).
`cardsBy="frame"` makes `cards` follow the table's own width (a table in a side panel) instead of the window's.
`groups` (`{ id, label, cells?, rows }[]`, type `DataGroup`) replaces `rows` with heading rows that have cells of
their own and open and close (`aria-expanded`), their rows under them; on cards, a headed list per group.
`EditableCell` (`label`, `value`, `field`, `onSave`, children for the shown value) is a cell that becomes the
screen's own field on a press: Enter or leaving with a change saves, Escape cancels, pending and a failure show
on the cell, and the focus returns to it.
A wide table scrolls sideways in its own region, and its columns fade out on each side that still hides more. When
the last column is the row's actions (`isActions`), it stays in view at the table's end while the others
scroll under it, so what a row can do is never cut off. `density="compact"` draws shorter rows, for a long
list read line by line (a log, a ledger). `pagination` adds a pager under it.

**Its states.** `status` is the state of the list's request (`"loading"`, `"error"`, `"ready"`), and the table
tells six cases apart by it and by whether it has rows:

| Case                                                  | What it draws                                                                                                                                                                                |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First load (`loading`, no rows yet)                   | skeleton rows, as many as a page holds (`pagination.pageSize`, 5 without `pagination`; at most 20), with the table's column count; under `cards` on a phone, plain skeleton rows, at most 10 |
| Refreshing (`isRefreshing`, or `loading` with rows)   | the rows stay, the frame is `aria-busy` and a thin line pulses on its top edge (still under reduced motion); the pager stays, with its focus                                                 |
| Refresh failed (`error`, `rows` passed)               | the rows stay, under a notice «به‌روزرسانی انجام نشد» with «تلاش دوباره» (`onRetry`); a live region says it                                                                                  |
| A question failed (`error`, `rows` undefined)         | the error state with `onRetry`, or your own `errorState`                                                                                                                                     |
| No data yet (`ready`, no rows)                        | the empty state made from `emptyTitle`, `empty` (words or a node), `emptyIcon` and `emptyAction`                                                                                             |
| No results (`ready`, no rows, `onClearFilters` given) | «موردی پیدا نشد», «جست‌وجو یا فیلترها را تغییر دهید.» and «پاک کردن فیلترها»; `noResults` replaces it                                                                                        |

Pass `onClearFilters` only while a search or a filter narrows the list. While loading, "with rows" also counts
the last rows the table drew: a screen that sets `rows={undefined}` and `"loading"` while the next page loads
keeps the old page on screen, busy, instead of a skeleton that takes the pressed pager button (and its focus)
away. An error never borrows them: `status="error"` with `rows` passed is a failed refresh (the caller still
holds data, so the rows stay under the notice), and with `rows` undefined it is a new question that failed (a
filter changed, a first load), so the full error state is drawn and no old answer is shown under new filters.

```tsx
const q = useQuery({ queryKey: ['users', filters, page], queryFn });

<DataTable
  ariaLabel={t.users.title}
  columns={columns}
  rows={q.data?.items}
  getRowId={(user) => user.id}
  // isPending: no data yet. A failed refetch keeps q.data, so it lands on "refresh failed" by itself.
  status={q.isPending ? 'loading' : q.isError ? 'error' : 'ready'}
  isRefreshing={q.isFetching}
  onRetry={() => void q.refetch()}
/>;
```

On a phone a table is hard to read, so `cards="sm"` or `cards="md"` turns the table into one bordered list below
that breakpoint, a rule between rows. A row's line holds the checkbox (when rows are chosen), the `isRowHeader`
column as its title, the cells marked `cardSummary: true` beside it without their labels (mark the cells that
explain themselves: a status chip, a usage bar), a `RowActions` kebab and an expander, a chevron button with
`aria-expanded`; under a coarse pointer each is a 44px button of its own, so the two never share a hit area. A
kebab wrapped in your own component is not recognised by its type: mark its column `isRowMenu: true`. The other columns unfold under the line as labels and
values, then the footer buttons (the `isActions` cells that are not a kebab). With no `cardSummary` column, a row
of three fields or fewer shows them all with their labels and has no expander, and a longer one shows its first
two and folds the rest. With `onRowAction` a press on the line opens the row and only the chevron unfolds it;
without it a press on the line unfolds it. Leave a column out with `hideOnCard: true`. Without an `isRowHeader`, the
title is the first column a card shows, never the actions or a hidden one. Every value sits at the
start of its line, a left-to-right one (an id, a link) too. Only one layout is
in the DOM at a time (the server and the first client render draw the table), so text and roles are never
duplicated; the cards are a list named by `ariaLabel` with `data-testid="data-cards"`. `useIsNarrow` takes
`"sm"` or `"md"` and is the same media query as a hook, for a screen that swaps its own layout (a filter bar
that collapses); the server and the first client render say no.

```tsx
<DataTable ariaLabel={t.invoices.title} columns={columns} rows={rows} getRowId={(row) => row.id} status={status} onRetry={refetch} emptyTitle={t.invoices.emptyTitle} empty={t.invoices.empty} />
```

A list a person works on, as in an admin panel, adds the props below; each is optional and a table without
them is the one above.

**Choosing rows.** `selectedKeys` (a `ReadonlySet<string>` of row ids) and `onSelectionChange(keys)` turn
selection on: a checkbox in every row and a select-all in the header, which is indeterminate while only part
of the page is chosen and works from the keyboard (Space on a row chooses it). A chosen row is tinted. The set
is ids across pages: select all adds this page's rows and clearing it removes only them, so what was chosen
on another page stays (clear the set yourself when the search or the filters change, if your list wants
that). What `onSelectionChange` reports is always ids. With `pagination.total` and `onSelectAllMatching`, a
line over the list says «همهٔ ۲۰ مورد این صفحه انتخاب شد.» once the page is chosen and offers «انتخاب همهٔ
۳۲۰ مورد»; the screen then passes `selectedKeys="all"` (type `RowSelection`), every row is drawn chosen, the
line says «همهٔ ۳۲۰ مورد انتخاب شد.» with «پاک کردن انتخاب», and the bulk action runs on the search and
filters rather than on ids; unchecking a row turns it back into the page's ids. `maxSelected` caps how many
rows are chosen together: select all stops at the cap, the other rows are locked and the line says
«حداکثر ۵۰ مورد را می‌توان با هم انتخاب کرد.»; «انتخاب همهٔ … مورد» is not offered when `pagination.total` is
above `maxSelected`. On cards each card has its checkbox, named after the card, and
a select-all stands above the list. Show a bulk bar with `ActionBar` (which also holds an automatic
`ListToolbar.Refresh`: rows do not move under a selection).
`isRowSelectable={(row) => boolean}` leaves a row out (a twin of another receipt): its checkbox is drawn
disabled, select-all passes over it, and it still opens with `onRowAction`.

**The keyboard.** `keyboardNavigationBehavior` is React Aria's prop. By default it is `"tab"` (HeroUI's):
the rows are reached with the arrows, and every control in a cell (a copy button, a «مشاهده» link) is a tab
stop of its own: Tab goes from one to the next, row after row (Nasim keeps Tab with the control, as React
Aria's grid would send it past the last row). While the focus is inside such a control, React Aria keeps
the other keys there too: the arrows, Home, End and Escape do not move the grid or clear the selection
until the focus is back on a row. `"arrow"` makes the table one tab stop (WAI-ARIA APG «Grid»): Tab enters it
on a row and leaves it, the arrows move between rows and cells and into a cell's control, Home and End go to
the first and last, Escape clears the selection, and the grid moves from the control's own row. Choose it
for a long table with few controls per row, where tabbing through every row is a chore; keep the default
where a product checks that Tab reaches every control.
In both, a control in a cell keeps from the row only the keys that would open or choose it: a button keeps
Enter and Space, a text field its letters, Space, Ctrl+A and its caret keys (in `"arrow"` an arrow at the
edge of its text goes on to the next cell, as in a spreadsheet), a number field or a select its arrows too.
A control that takes focus by a click keeps it. A sortable header that is a link (`sortHref`) draws its own
focus ring. When a control of the list goes away under the focus (the retry of a failed refresh, the last
row of a page), the focus goes back into the list, never to the page; a person who pressed elsewhere is left
alone.

**Ordering.** Mark a column `allowsSorting: true` (its `header` is a string: it is what a screen reader hears
when the order changes) and pass `sortDescriptor` (`{ column, direction }`, the type `SortDescriptor`, with
`direction` `"ascending"` or `"descending"`) and `onSortChange`. The first press on a header sorts
ascending and the next flips it; the header says so with `aria-sort`, a chevron and a live announcement. The
table never sorts the rows: the screen (or the server) does. Cards have no headers, so a screen offers
`ListToolbar.Sort` with the same descriptor.

**Opening a row.** `onRowAction(id)` is called for a press on a row or Enter on it (on a card, a press on
its title, which is a button). A button or a link inside a cell keeps its own press and opens nothing, and
while rows are chosen a press on a row chooses it instead, as in React Aria.

**A fixed height.** `maxHeight` (a CSS length such as `"32rem"`) makes the rows scroll inside a region that
tall while the header stays in view, and the footer stays under it. Cards ignore it: the page scrolls.

**Pages.** `pagination` is `{ page, pageCount, onPageChange }` for a list that knows its page count, which
draws `Pager` under the rows when there is more than one page. With `{ page, total, pageSize, onPageChange }`
the table knows the rows it holds in all and draws a summary in words («۱ تا ۲۰ از ۳۲۰», polite live), numbered
pages with ellipses (the number of buttons stays the same wherever the page is, and a phone gets fewer so
44px buttons fit) and, with `pageSizes` (`[10, 20, 50]`) and `onPageSizeChange(size)`, a select labelled
«تعداد در صفحه». The screen resets the page to 1 when the size changes (the list state does it). The type is
`DataPagination`, and it has two more forms. A cursor API that knows no total gives `{ page, hasNext,
onNext, onPrevious }` (`hasPrevious` when the API says it, `isFetching` while the next page loads), which
draws `Pager`: nothing for a first page with nothing after it. A list that grows instead of paging gives
`{ hasMore, onLoadMore, isLoadingMore }`: a «نمایش بیشتر» button under the rows (a visible button, not a
sentinel that loads on scroll, so a keyboard and a screen reader reach it; React Aria's `Table.LoadMore` is
that sentinel), pending and still focused while it loads, the new rows said once in a polite region («۲۰
مورد دیگر نمایش داده شد»), and when nothing is left the focus moves to the first of the rows that came; on
cards too. A page that comes back empty although it is not the first (its last rows were deleted, an old
link) asks for the last page that exists, or the previous one on a cursor list. Previous pressed onto the
first page, or next onto the last, hands the focus to the current page (to the other button in `Pager`)
instead of leaving it on a disabled one.

**Links.** For a table drawn by a client component over a list that the server renders, `pageHref(page)` on
a numbered or counted `pagination` makes every page a link, and `sortHref(column)` makes each sortable
header a link to the list in that order (a press on the header or Enter on it follows the link, and
`aria-sort` stays). The links go through `NasimApp`'s router, and work without JavaScript.

```tsx
const [sort, setSort] = useState<SortDescriptor>({ column: 'createdAt', direction: 'descending' });
const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

<DataTable ariaLabel={t.users.title} columns={columns} rows={users} getRowId={(user) => user.id} status={status} cards="md" maxHeight="70dvh" sortDescriptor={sort} onSortChange={setSort} selectedKeys={selected} onSelectionChange={setSelected} onRowAction={(id) => router.push(`/users/${id}`)} pagination={{ page, total, pageSize, pageSizes: [10, 20, 50], onPageChange: setPage, onPageSizeChange: changeSize }} />;
```

`Pager` is the previous and next buttons with the page in words, «صفحه ۲ از ۵»: pass `pageCount`, or
`hasNext` for a cursor-paged list that does not know its end (and `hasPrevious` when the API knows it), and
`isFetching` to say it is refreshing. A new page is said once, in a live region of its own; the passing
«در حال به‌روزرسانی» is not announced. `previousHref` and `nextHref` make the buttons links, for a list
rendered on the server (strings, so a Server Component passes them); `onPrevious` and `onNext` are then
optional. Its buttons are 44px under a coarse pointer.

```tsx
<Pager page={page} hasNext={Boolean(nextCursor)} onPrevious={back} onNext={forward} />
```

### `RowActions`

The kebab of a row: one icon button that opens a menu of what can be done to that row. `label` names the button
after the row (the table has one in every row, so a screen reader needs the row in it; without it the name is
«اقدام‌های بیشتر»), `items` are `{ id, label, icon?, tone?, section? }` and `onAction(id)` receives the id chosen,
after which the menu closes. An item with `tone: "danger"` is tinted and goes last, after a separator, whatever
its place in `items`; items with the same `section` sit together under it as a heading. The menu scrolls inside
the room the screen has, and on a phone it rises as a `BottomSheet`. It sits in a cell of the actions column (`isActions: true`), where it opens no row.

```tsx
<RowActions
  label={t.users.actionsOf(user.name)}
  items={[
    { id: 'edit', label: t.users.edit, icon: <PencilIcon /> },
    { id: 'delete', label: t.users.delete, tone: 'danger' },
  ]}
  onAction={(id) => run(id, user)}
/>
```

### `ListToolbar`

The bar above a list, made of parts the screen picks: a search, status tabs with counts, one filters button (or
facet buttons that wear their chosen value), a sort menu, a column menu, the refresh control
and the primary action at the end. `ListToolbar` is the frame, a named group (`label`) that is one row on a
desktop; on a phone the search has the first row to itself, the tools come under it with their words, and the
tabs take a row of their own that scrolls sideways. Each part is a member and the screen uses only the ones it needs, in the order it
wants them. `isDisabled` on the frame switches off every part at once (through context, not by hand), except the
`Actions`, which are the screen's own buttons.

- `ListToolbar.Search`: `label`, `value`, `onChange`, `onSubmit?` (Enter), `placeholder?` (a `SearchBox`).
- `ListToolbar.Tabs`: `label`, `items` (`{ id, label, count? }`, the count in Persian digits after the name:
  «فعال ۱٬۲۰۰»), `value`, `onChange(id)`. Controlled.
- `ListToolbar.Facet`: `label` (the facet's name), `options` (`{ id, label }`), `value`, `onChange`. The button
  shows the chosen value instead of the name («سرور» becomes «آلمان ۱», its name for a screen reader
  «سرور: آلمان ۱») and is tinted while a value is on, with a clear button beside it. The menu starts with «همه»
  (`allLabel` words it), which clears the facet. One value is `value: string | null`; `selectionMode="multiple"`
  makes it `value: string[]`, shown as the first value and a count of the rest.
- `ListToolbar.Sort`: `columns` (the table's own: it offers those with `allowsSorting`, so the menu and the headers
  never disagree) or `options`, `value` (a `SortDescriptor`, the same one `DataTable` takes, so a header and the
  menu drive one state: a card list has no headers), `onChange`, `label?`. The menu lists the columns and then the
  two directions; a column picked keeps the direction. It keeps its words on a phone, cut to fit; `Columns`
  keeps only its icon under 640px.
- `ListToolbar.Filters`: `groups` (`FilterGroup[]`: `{ id, label, options | sections, selectionMode?, value,
onChange }`, where `sections` are `{ id, label, options }` and `selectionMode` is `"multiple"` by default; or
  `{ type: 'dateRange', presets? }`, `{ type: 'amountRange', unit }`, whose one value is «from..to» in the same
  list state and address, `readRange` in `@nyxon/nasim/list` reads it), `resultCount?` (the phone sheet's button
  then says «نمایش ۲۴ نتیجه») and `label?` («فیلترها»). One button with a funnel, its word and a count of the chosen values opens
  every group: on a desktop a popover with the groups side by side, each a labelled list whose options wear a
  box (a square for several, a circle for one), ticked when chosen, and whose
  long list scrolls inside it, and «پاک کردن همه»; on a phone the same lists in a `BottomSheet` with 44px rows. A
  choice applies at once. Under the toolbar's row the chosen values are chips («سرور: آلمان ۱») with a remove
  button, in one line that scrolls sideways, ending with «پاک کردن همه»; nothing is drawn while nothing is chosen.
  Use it instead of a row of `Facet` buttons. Pass `onClearAll` and «پاک کردن همه» writes once through it;
  without it each group's `onChange([])` is called in turn, which keeps only the last one when the screen
  writes one state object (or the URL) from a snapshot. A group with `isExternal: true` is a filter that lives
  outside the panel (a status chosen from `StatCard`s over the list): it is not listed in the panel, but it is
  counted on the button, shown as a chip (named by its `options`) and cleared with the rest. Removing a chip
  moves the focus to the next chip, then to the filters button; «پاک کردن همه» returns it to the button, and
  so does a `Facet`'s clear button to the facet. Crossing the 640px breakpoint closes the sheet or popover.
- `ListToolbar.Columns`: `options`, `value` (the ids shown), `onChange(ids)`, `label?`. The screen passes the
  shown columns to `DataTable`; at least one stays on.
- `ListToolbar.Refresh` (type `RefreshProps`): the one refresh control of a list, and it owns its timer.
  - `onRefresh` fetches the list again. Return the promise (TanStack Query's `refetch()`) and the part knows
    when the request ends; or pass `isRefreshing` (`isFetching`), which also covers a fetch the screen started
    itself. While a request runs the button is `aria-disabled` and a press is ignored.
  - `updatedAt` (milliseconds, TanStack's `dataUpdatedAt`) is when the rows shown arrived: the button carries
    it after its name («به‌روزرسانی · ۲ دقیقه پیش», from 640px up), the menu says the whole sentence
    («آخرین به‌روزرسانی ۲ دقیقه پیش») and so does the button's description. The automatic count starts again
    from it, so a fetch made elsewhere (a filter, a mutation) also resets it.
  - `interval` (seconds, `0` off) turns on automatic refresh and a menu joined to the button, one control with
    two halves: off, 15, 30 and 60
    seconds (and your own value), and «توقف موقت» / «ادامه» to pause it without losing the time left (WCAG
    2.2.2). With `onIntervalChange(seconds)` the screen holds the choice (to remember it); without it the part
    does, starting from `interval`. Without `interval` there is no menu and no timer.
  - The next refresh is a deadline counted from the moment data arrives (or the last press), never from when a
    request started. It never fires over a request in flight; it waits while the tab is hidden, the toolbar is
    disabled, a Nasim overlay is open (a dialog, a sheet, the `ActionBar` of chosen rows) or any React Aria
    menu or popover is open (a row's kebab, the filters), and when the deadline passed meanwhile it refreshes
    once as soon as it may. The icon wears a ring that drains toward the next refresh (hidden under reduced
    motion; the menu button's dot still says it is on).
  - A press is followed in its one polite status: «در حال به‌روزرسانی» once its request starts, then the outcome
    when that request ends: «به‌روز شد» if `updatedAt` moved, «به‌روزرسانی انجام نشد» if it did not or the
    promise rejected. TanStack Query's `refetch()` resolves on an error too and leaves `dataUpdatedAt` where it was,
    so pass `updatedAt` for a failure to be heard; without it only a rejection counts as one. An automatic refresh
    is quiet, and if it fails the list says so (`DataTable`'s live region). A pressed one that fails is said by this
    control and, under a `DataTable`, by the list too: twice, so that a list of your own still hears it. A pressed
    refresh that brought rows shows a tick in place of the icon for a moment. Its name never changes; under
    640px it keeps only its icon, and the pair is 44px on a coarse pointer.
  - `label?` (default «به‌روزرسانی»).
  - Refresh what the screen shows: refetch the list's own query, not a whole key prefix that also holds an open
    side panel or dialog.
  - `ListToolbar.AutoRefresh` (`every`, `onRefresh`, `isRefreshing`; type `AutoRefreshProps`) is kept for one
    version as `Refresh` with `interval={every}`; it goes in the next minor version.
- `ListToolbar.Actions`: the end slot; whatever it holds is pushed to the end.

```tsx
const [seconds, setSeconds] = useState(30);

<ListToolbar label={t.users.filters} isDisabled={status === 'loading'}>
  <ListToolbar.Search label={t.users.search} value={query} onChange={setQuery} />
  <ListToolbar.Tabs label={t.users.statuses} items={statusTabs} value={statusTab} onChange={setStatusTab} />
  <ListToolbar.Facet label={t.users.server} options={servers} value={server} onChange={setServer} />
  <ListToolbar.Facet label={t.users.protocol} options={protocols} selectionMode="multiple" value={chosenProtocols} onChange={setChosenProtocols} />
  <ListToolbar.Sort options={sortable} value={sort} onChange={setSort} />
  <ListToolbar.Columns options={allColumns} value={shownColumns} onChange={setShownColumns} />
  <ListToolbar.Refresh onRefresh={refetch} isRefreshing={isFetching} updatedAt={dataUpdatedAt} interval={seconds} onIntervalChange={setSeconds} />
  <ListToolbar.Actions>
    <Button onPress={create}>{t.users.create}</Button>
  </ListToolbar.Actions>
</ListToolbar>;
```

### `ActionBar`

A pill at the bottom centre of the screen while rows are selected: the count in words, the actions on them and a
button that clears the selection. `count` (rows selected) decides whether it shows, `label` is the count in words
from the screen's strings, `onClear` clears the selection, and the children are the actions: `ActionBar.Action`
(`label`, `icon?`, `tone?: "danger"`, `isDisabled?`, `onPress`) or any button. Put the destructive action
last; `tone="danger"` tints it. Under 640px an action that has an icon shows only the icon (its words stay for a
screen reader), so a row of them fits a phone, and a row that still does not fit scrolls sideways inside the
pill, never squeezing a button under its neighbour; every control is 44px under a coarse pointer. `showLabels`
keeps every action's words on a phone instead: the bar takes the screen's width and the actions, icon and words,
fill a line under the count (prefer it; a row of bare icons is a guess).

It is a toolbar, named «اقدام‌های گروهی», so the arrow keys move along its buttons. It sits above the home
indicator, Telegram's bars and a bar of the host (`useBottomBar`), and toasts rise above it while it is open, so a bulk action's toast never covers it; it lets presses through
around the pill. It appears with a short rise and fade (opacity and translate only, none under reduced motion);
closed it is invisible and out of the tab order. The count is said in a polite status. It registers as a layer
(`useRegisterOverlay`), so the host's Back button calls `onClear`; so do Escape inside the bar and its button,
and focus goes back to where it was before it entered the bar. Pair it with `DataTable` selection:

```tsx
<DataTable ariaLabel={t.users.title} columns={columns} rows={users} getRowId={(user) => user.id} status={status} selectedKeys={selected} onSelectionChange={setSelected} />
<ActionBar count={selected.size} label={t.users.selected(selected.size)} onClear={() => setSelected(new Set())}>
  <ActionBar.Action label={t.users.disable} icon={<PauseIcon />} onPress={disable} />
  <ActionBar.Action label={t.users.delete} icon={<TrashIcon />} tone="danger" onPress={askToDelete} />
</ActionBar>
```

### `DecisionBar`

The actions on the one item on screen (a receipt to approve, an order to deliver), in a footer that is
sticky: it stays at the bottom of the screen, or of the box that scrolls it (a `SidePanel`'s body), while
the item is on screen, clear of the home indicator and a host's tab bar. `summary` is what the decision is
about («۳ از ۱۲ رسید»), at the start; the children are `DecisionBar.Action` (`label`, `onPress`, `tone`
`"primary" | "secondary" | "danger"`, `shortcut?`, `isDisabled?`, `isPending?`, `confirmTitle?`,
`confirmDescription?`, `reason?`) or any button, the main one last. On a phone the actions share the
width. A promise `onPress` returns holds the bar: that action spins and the others wait.
`confirmTitle` asks first with a `ConfirmDialog`, `reason` adds its reason field and `onPress` receives
it. `shortcut` is one Latin letter or digit matched by the key's place (so «a» works on a Persian
layout), shown as a key cap on a desktop and never fired while a field, a dialog or a menu has the
keyboard. `isOpen={false}` takes it away; it slides in when it comes back, still under reduced motion.
The box that scrolls it keeps room for it at its bottom, so a focused field never hides under it.
`ActionBar` is for the chosen rows of a list; `FormPage` and `SettingsSection` draw their save bars
with this one.

```tsx
<DecisionBar summary={t.review.position(at, total)}>
  <DecisionBar.Action label={t.review.reject} tone="danger" shortcut="r" confirmTitle={t.review.rejectTitle} reason="required" onPress={(reason) => reject.mutateAsync({ id, reason })} />
  <DecisionBar.Action label={t.review.approve} tone="primary" shortcut="a" onPress={() => approve.mutateAsync(id)} />
</DecisionBar>
```

### `Modal`

A dialog for a form or a detail that suits the screen: centred from 640 px up, a sheet along the bottom
edge below it, with its safe areas, by default. It is one element at every width (HeroUI's `auto`
placement), so turning a phone never remounts it or loses what was typed. On a phone the
sheet is edge to edge, up to 85% of the visible height, and a press on the backdrop is ignored for half a second
after the content changes height, as on `BottomSheet`. `presentation="dialog"` centres it on every screen, a card with
a margin on a phone (a short message). Before this release `Modal` passed no placement, so HeroUI's `auto` already put it
at the bottom of a phone, as a card with a 16 px margin; neither value brings that look back. `title`, `description` (under the title; it describes the
dialog), `children` (the body, which scrolls and is a named keyboard stop only when it does), `footer`
(the cancel first, the main action last; it stays in view, and on a phone its buttons share the width),
`size` (`"xs"` to `"lg"`), `className` (on the dialog), `closeLabel`.

The height follows the visual viewport, so with the on-screen keyboard up the body scrolls and the footer
stays above the keyboard. `isDismissable={false}` for a form with unsaved input: the backdrop and Escape
close nothing, Back still does (`FormDialog` asks first instead). `isBusy` closes it by nothing while a
request runs. It registers as a layer, so Telegram's Back button closes it. Its corner button is named
«بستن پنجره», so a «بستن» in the footer is the only button of that name. The phone sheet does not drag:
a drag is `BottomSheet`'s.

```tsx
<Modal isOpen={open} onOpenChange={setOpen} title={t.team.invite} footer={<Button onPress={send}>{t.team.send}</Button>}>
  {fields}
</Modal>
```

### `FormDialog`

A `Modal` that holds a form: the fields in the body, the cancel and a named submit in the footer.

<!-- prettier-ignore -->
```tsx
<FormDialog
  isOpen={open}
  onOpenChange={setOpen}
  title={t.ledger.manualTitle}
  submitLabel={t.ledger.record}
  form={form}
  onSubmit={(values) => record.mutateAsync(values)}
>
  <FormFields form={form}>
    <NumberField name="amount" label={t.ledger.amount} />
    <TextAreaField name="note" label={t.ledger.note} />
  </FormFields>
</FormDialog>
```

The submit shows its pending state and takes no second press; the dialog is busy meanwhile, so nothing
closes it. It closes when `onSubmit` resolves, and stays open, with what was typed, when it returns or
resolves to `false` (a step to confirm first), throws or rejects; report the failure inside it (a
`Notice`). Enter in a field submits.

The pending state is the promise `onSubmit` returns, and nothing else: `FormDialog` takes no
`isPending`, unlike `FormRoot`. Pass a mutation's `mutateAsync` (or any function that returns its
promise); a `mutate`, which returns nothing, closes the dialog at once, before the request has answered.

A close while the form is dirty asks first («تغییرات ذخیره‌نشده دور ریخته شود؟»): Escape, a press on the
backdrop, Back, the close button and the cancel all do. «ادامهٔ ویرایش» goes back to the form, and Back
closes the question first. «دور ریختن تغییرات» closes it (and resets a `form` to its default values).

Two ways to hold the fields, no form library of its own. Fields bound by `name`: put them in `FormFields`
and pass the same `form` (`useForm`'s return); the values are validated before `onSubmit(values)` runs, the first invalid field is
focused, and the form's own `isDirty` is used. Controlled fields: leave `form` out, pass `isDirty`
yourself, validate inside `onSubmit()` and return `false` to stay open. `tone="danger"`, `size`,
`presentation`, `description`, `className`, `cancelLabel`, `closeLabel` and the four `discard*` /
`keepEditingLabel` strings as for `Modal` and `ConfirmDialog`.

### `FormPage`

A long form on a page of its own (a product, a category, a festival) as titled sections, saved from one
bar. Put it inside the form root the screen has: a `FormRoot` (pass its `form` here too) or an
`ActionForm`. `FormPage.Section` (`title`, `description?`, `children`) lays its heading beside its
fields when the page is 768px wide of its own, above them otherwise, the fields on one card. The bar
appears at the first change and sticks to the bottom of the screen: «۲ تغییر ذخیره‌نشده», «دور ریختن»
(asks first) and «ذخیرهٔ تغییرات», which submits the form around it. With `form` the count and the
discard are React Hook Form's; with an `ActionForm` the page compares what the form would post with what
it posted last. A save that went through makes the values it sent the new start and the bar goes (an edit
typed while it ran stays a change); one that threw, or left `error` (shown in the bar) or the root's
`errors`, keeps it, and a discard takes the changes and the error away together. Leaving with changes asks
first (a link in the app, a menu item's too; the browser asks on a reload). `aside` holds a summary beside the form from
1280px.

```tsx
<FormRoot form={form} onSubmit={(values) => save.mutateAsync(values)}>
  <FormPage form={form} error={saveError}>
    <FormPage.Section title={t.product} description={t.productHint}>
      {nameAndCategory}
    </FormPage.Section>
    <FormPage.Section title={t.price}>
      <AmountField name="price" label={t.price} />
    </FormPage.Section>
  </FormPage>
</FormRoot>
```

### `SettingsSection`

A settings page is a column of `SettingsSection`s (`title`, `description?`, `onSave?`), each a card of
rows: the name and its line at the start, one control at the end. One rule for saving, written once:
`SettingSwitch` (`value`, `onSave`, `confirmOn?`, `confirmOff?`) and `SettingSelect` (`value`, `options`
with an optional `confirm` each, `onSave`) save the moment they change and the row says «در حال
ذخیره…», «ذخیره شد», or «ذخیره نشد؛ مقدار قبلی برگشت.» with «تلاش دوباره» and the old value back (a
string the promise rejects with is shown instead). Fields bound by `name` inside a section with `onSave`
(their saved value as `defaultValue`) are typed values: a bar appears at the section's foot after a
change and saves them together, `onSave(values)` by name. `SettingLink` (`href`, `value?`) is a row that
opens a sub-page, with the current value and a chevron that turns with the direction; `SettingRow` puts
any control at a row's end (an action button). Every row takes `isDisabled` and `disabledReason`. On a
phone a switch stays at the end; a select and a field drop under their name. No toast, no save button
beside a field.

```tsx
<SettingsSection title={t.payment} onSave={(values) => api.savePayment(values)}>
  <SettingSwitch label={t.card} value={data.card} onSave={(on) => api.setCard(on)} />
  <NumberField name="invoiceMinutes" label={t.invoice} defaultValue={data.invoiceMinutes} />
  <SettingLink label={t.gateways} value={t.active(data.gateways)} href="/settings/gateways" />
</SettingsSection>
```

### `Tabs`

Tabs on React Aria: `label` names the list, `items` are `{ id, label, content?, isDisabled? }`, and the
selection is controlled with `selectedKey` and `onSelectionChange(id)` or left to `defaultSelectedKey`.
Leave `content` out when the page shows what the tab selects (route tabs). HeroUI's buttons that scroll a
long list are named in Persian here, not in its English.

```tsx
<Tabs label={t.settings.sections} items={sections} selectedKey={section} onSelectionChange={setSection} />
```

`isFlush` drops the panel's side padding and `isSingleLine` keeps each label on one line. `Tabs` and
`NavTabs` wear one look: the grey track framed by the field edge, as wide as its tabs, the raised pill on the
current one, 36px tabs (44px on a coarse pointer). A list wider than its place scrolls with a fade on the
side that hides more and a round button there for a mouse, and keeps the selected tab in view.

### `NavTabs`

Sibling pages that share one menu entry (invoices, payment links and the sales report under «فروش»),
switched with a tab-looking bar. Each tab is a link to a page of its own inside a `<nav>` named by
`label`, and `isCurrent` marks the page on screen with `aria-current`; left out of every tab, the address
decides as in `SideNav`. `Tabs` is for panels on one page. Links navigate through the provider, are 44px
tall on a coarse pointer, and the arrow keys walk the row. It is also a dashboard's third level: the
sidebar stops at an entry and its `items`, and the pages under a second-level entry are NavTabs there.

```tsx
<NavTabs label={t.sales.sections} items={sections.map((tab) => ({ href: tab.href, label: tab.label, isCurrent: tab.href === pathname }))} />
```

## Forms

React Hook Form + Zod. Fields read the form from context, validate with `validationBehavior="aria"`
(the resolver owns the rules) and show the resolver's message under the field. Loading `FormRoot` also
sets Zod's Persian locale as a fallback (a page without a form does not ship Zod); a schema should still
pass its own messages.

React Hook Form belongs to `FormRoot` alone. A field given a `name` reads its value through the form, and
a field given `value` and `onChange` does not, so a page whose fields are all controlled, or that posts
`FormData` through `ActionForm`, never downloads React Hook Form. A field with a `name` and no `FormRoot`
or `ActionForm` around it throws an error that says so.

Every field works in one of two ways, told by its props:

- **In a form**: pass `name`, the key in the form values (`FormRoot`) or in the posted `FormData`
  (`ActionForm`, where `defaultValue` is its starting value). The field reads and writes the value itself.
- **Controlled**: pass `value` and `onChange` (and `errorMessage` for the text under the field). For a
  filter bar, a dialog, a flow that keeps its own state, where a form library would only be in the
  way. The field draws the same, validates nothing itself, and is invalid exactly while
  `errorMessage` is set.

```tsx
<TextField label={t.filters.search} value={query} onChange={setQuery} />
<SelectField label={t.filters.status} value={status} onChange={setStatus} options={statuses} />
```

Every field, named or controlled, takes the same props besides its value:

| Prop                                     | What it does                                                                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`, `description`                   | Name the control and help under it; both are tied to the control for a screen reader.                                                                                     |
| `errorMessage`                           | The message under the field. Controlled, the field is invalid exactly while it is set; named, it is shown instead of the form's own while set.                            |
| `isRequired`, `isDisabled`, `isReadOnly` | Read-only stays focusable and readable, nothing in it changes. A required select says so in its name («، الزامی»), since its trigger is a button.                         |
| `onBlur`                                 | Focus left the field; in a form the form's own blur runs too.                                                                                                             |
| `ref`                                    | The element a person types in or presses first: the input, the select's trigger, a group's checked or first option, a date's first segment, a stored secret's «جایگزینی». |
| `className`, `data-testid`               | Reach the field's root; `className` is merged with the field's own classes (`tv()`), so `gap-4` replaces the field's gap instead of fighting it.                          |

After a failed submit the first invalid field takes the focus, whatever its kind (a radio group, a switch, a
date), and its message is read with it. Every error is the field's `FieldError`, tied to the control by
`aria-describedby`, never a loose paragraph.

Help for a field is its `description`, never a paragraph beside it and never an `aria-describedby` passed
to the field (a field takes neither: it would be dropped). The description is tied to the control for a
screen reader, also when it appears after the field did (the hint of the option just chosen is
`description={hints[choice]}`).

### `FormRoot`

```tsx
const form = useForm<Values>({ resolver: zodResolver(schema), mode: 'onTouched' });
const save = useMutation({ mutationFn: api.saveAccount });

<FormRoot form={form} onSubmit={(values) => save.mutate(values)} isPending={save.isPending} errors={fieldErrorsOf(save.error)} formError={save.error ? t.account.saveFailed : null} className="flex flex-col gap-4">
  <TextField name="email" type="email" dir="ltr" label={t.account.email} isRequired />
  <SubmitButton>{t.common.confirm}</SubmitButton>
</FormRoot>;
```

`onSubmit` receives validated values. One press is one submission, whatever it returns:

- a promise (`mutateAsync`, an `async` function) holds the form pending until it settles;
- with `mutate`, which returns nothing, pass the mutation's `isPending`: the form holds from the press until
  that `isPending` has come and gone (TanStack Query reports it on a later task, where a second Enter or a
  double tap used to slip through);
- with neither, the handler is done when it returns, and the next press is a new submission.

While pending, `SubmitButton` spins and takes no press, Enter in a field submits nothing, and the focus comes
back to the button when it is enabled again.

`errors` puts what the server said on its fields, by name (`{ email: 'این ایمیل ثبت شده است' }`, or a
list of messages per name, as Zod's `flatten().fieldErrors` gives): each field shows its message until the
person changes it, and the first field marked takes the focus, so the message is read. What counts is what the errors say: a new but equal object on a re-render (a refetch) changes nothing and moves no focus; a different answer, or the same one again after a submit, shows again. `formError` is the
one message that belongs to no field, above the fields as an alert. Both work the same in `ActionForm`.

Only `form`, `onSubmit`, `isPending`, `errors`, `formError`, `children`, `className`, `id`, `aria-label`
and `data-testid` are accepted: validation is the schema's, so React Aria's own `validationBehavior`,
`validationErrors` and `action` are not passed through. A schema should pass its own messages, and
`mode: 'onTouched'` says them after a field is left, not on the first keystroke.

### `FormFields`

The fields of a form whose submit is not a button inside it: Telegram's MainButton, a sheet's footer.
Fields bind by `name` exactly as in `FormRoot`, but no `<form>` is drawn, so Enter in a field submits
nothing, and a small form of its own (a discount code with its own apply button) may sit inside. The
owner submits with `form.handleSubmit(...)` and guards a second press itself.

```tsx
<BottomSheet footer={<Button onPress={() => void submit()}>{t.checkout.pay}</Button>}>
  <FormFields form={form}>
    <CodeField />
    <SwitchField name="useWallet" label={t.checkout.useWallet} />
  </FormFields>
</BottomSheet>
```

### `ActionForm`

A form without a form library: the fields bind by `name` as in `FormRoot` and post their values as
`FormData`, to a server action, `useActionState`'s dispatch or a handler of your own (`action`). React Hook
Form is not in the page. A named field keeps its own value from `defaultValue`.

```tsx
const [state, dispatch, isPending] = useActionState(saveShop, {});

<ActionForm action={dispatch} isPending={isPending} errors={state.errors} formError={state.message}>
  <TextField name="name" label={t.shop.name} defaultValue={shop.name} isRequired minLength={3} />
  <TextField name="site" label={t.shop.site} type="url" dir="ltr" />
  <SubmitButton>{t.common.save}</SubmitButton>
</ActionForm>;
```

The browser checks each field (`isRequired`, `minLength`, `maxLength`, `type="email"` and `"url"`, a
number's or a date's range, the checks of `AmountField`, `PhoneField` and `CodeField`) when it is left after
a change and on submit, never while it is typed. The message says the actual reason in Persian: «این بخش
را پر کنید.», «دست‌کم ۳ نویسه بنویسید.», «نشانی وب درست نیست؛ با https:// شروع کنید.», not the browser's own
words in the device's language. A submit with an invalid field posts nothing and focuses the first one.

`action` runs in a transition; a promise it returns, or `isPending`, holds the form (one press, one
submission). `errors` and `formError` are what the action returned, as for `FormRoot`. What each field
posts: its text, a number as digits, a select's or a radio's `value`, a checkbox's `on`, each chosen value
of a group under one name, a date as ISO, a range as `<name>.start` and `<name>.end`, an amount as its
whole number, a phone in its `format`, files as files.

### `TextField`

`label`, `description`, `isRequired`, `isDisabled`, plus `type`, `placeholder`, `autoComplete`,
`inputMode`, `maxLength`, `minLength`, `autoFocus`, `spellCheck`. `dir="ltr"` for emails, usernames and
phone numbers (Latin text types and aligns correctly). The label may be a node (a visually hidden one,
when the screen already names the field).

### `SecretField`

A key, a token or a password the server keeps and never shows again: an API key of a payment gateway, a bot
token. It is write-only. The field never receives the stored value, only `isSet` (the server has one) and
`maskedHint` (what the server chooses to show of it, `••••1234`); there is no prop for the secret itself.

```tsx
<SecretField name="apiKey" label={t.gateway.apiKey} description={t.gateway.apiKeyHint} isSet={gateway.hasApiKey} maskedHint={gateway.apiKeyHint} />
```

It has three states, each a different thing to see:

- **Not set** (`isSet={false}`): an input, with an eye button that shows what is typed.
- **Set**: a «ثبت شده» chip and the masked hint, with «جایگزینی» and «پاک کردن». No input is in the page at all.
- **Replacing**: «جایگزینی» opens an empty input (never pre-filled) with the eye button and an «انصراف» that
  returns to the set state. Pressing «پاک کردن» marks the secret as to be cleared («پس از ذخیره پاک می‌شود»)
  with a «بازگرداندن» that undoes it, until the form is saved.

The input is a password input, `dir="ltr"` and monospace, with `autocomplete="new-password"` so the browser does
not fill in a password it saved for the site, and no spell check. The eye is named «نمایش مقدار» or «پنهان کردن
مقدار» and the text is hidden again whenever the field is left in the stored state. The two actions are named
with the field (`aria-labelledby` the button and the label: «جایگزینی کلید API»), so several of them on a page
are told apart. `isRequired` applies while nothing is stored.

What the form holds, and so sends, is one of three things:

| Value        | Means                            | A schema                                                 |
| ------------ | -------------------------------- | -------------------------------------------------------- |
| `undefined`  | Unchanged: send nothing          | `.optional()`                                            |
| `'some-key'` | The new text replaces the secret | `z.string().min(8)`                                      |
| `''`         | Clear the secret                 | `z.union([z.literal(''), z.string().min(8)]).optional()` |

An empty box is `undefined`, never `''`: only the clear button writes an empty string, so an `''` in the values
is always a person's decision. The owner of a form turns it into its request (`''` to `null`, `undefined` left
out). After a save, give the field its new `isSet` and `maskedHint` and reset the form: a new hint ends
«replacing». Controlled, the same three values go through `value` and `onChange`, with `errorMessage` shown in
every state.

### `NumberField`

```tsx
<NumberField name="seats" label={t.plan.seats} minValue={1} maxValue={10} />
```

The value is a `number`, or `undefined` while the box is empty. Also `step` and `formatOptions`.
`hideSteppers` drops the − and + buttons for a number that is an identifier, not a quantity.
React Aria reports a number when the box is left or Enter is pressed; `reportWhileTyping` reports it on every
keystroke (Persian and Arabic digits read as numbers, an emptied box as `undefined`, a half-typed minus not at
all), for a price or a filter that follows what is typed.

### `SelectField`

```tsx
<SelectField name="plan" label={t.plan.label} options={[{ value: '30', label: t.plan.days30 }]} />
```

In a form the value is the chosen option's `value` string, or `undefined`; controlled, it is that string
or `null`. An option may be `isDisabled`. `placeholder` defaults to the Persian one.

### `TextAreaField`

A multi-line `TextField` for notes and messages: `name`, `label`, `description`, `isRequired`,
`isDisabled`, `rows` (4), `placeholder`, `maxLength`, `autoFocus`. The value is the text as typed,
line breaks included.

```tsx
<TextAreaField name="note" label={t.services.note} rows={3} />
```

### `SwitchField`

An on/off saved with the form. It shows its error under it like any field (a schema that needs it on, a
server's answer). A switch that must be on to go on is a `CheckboxField`.

```tsx
<SwitchField name="renew" label={t.plan.autoRenew} description={t.plan.autoRenewHint} />
```

### `RadioGroupField`, `CheckboxGroupField`, `CheckboxField`

One of a few choices, any of a few, and one yes or no. Options are `{ value, label, description?,
isDisabled? }`: the label names the option and the description is read with it. The radio value is the
chosen `value`, the checkbox group's is the list of chosen values, and `CheckboxField`'s is a boolean,
with `label` and `description` like every field (its words as children still work and are deprecated).
The groups take `isRequired`. A few words each: a choice that needs a price or a long line is `OptionCards`.

```tsx
<RadioGroupField name="mode" label={t.link.mode} options={[{ value: 'live', label: t.link.live }]} />
<CheckboxGroupField name="scopes" label={t.team.scopes} options={scopes} />
<CheckboxField name="agree" label={t.terms.agree} />
```

### `DateTimeField`

A date and a 24-hour time in the Persian calendar with Persian digits (HeroUI's date picker under
`fa-IR-u-ca-persian`). The value stays the Gregorian local `YYYY-MM-DDTHH:mm` a form validates and
converts, or an empty string for no date; a clear button empties it. `calendarLabel` (the popover),
`timeLabel` (the time box in it, which its label names) and `clearLabel` default to «تقویم», «ساعت» and
«پاک کردن». A native form posts the moment as ISO `YYYY-MM-DDTHH:mm:ss`.

```tsx
<DateTimeField name="expiresAt" label={t.link.expiry} />
```

### `DateField`

One day in the Persian calendar: typed in its segments (Persian digits shown, Persian or Latin digits
typed) or picked from the calendar. The value is the Gregorian `YYYY-MM-DD` a form validates and an API
reads, or `''` for none, and a native form posts the same. `minValue` and `maxValue` (`YYYY-MM-DD`) bound
it: days outside are disabled in the calendar, and a native form says «کمتر از ۵ مهر ۱۴۰۵ پذیرفته نیست.».
The calendar is one tab stop (a grid moved through with the arrow keys, Page Up and Page Down for months),
each day named in Persian for a screen reader; `calendarLabel` and `clearLabel` default to «تقویم» and
«پاک کردن».

```tsx
<DateField name="birthday" label={t.profile.birthday} maxValue={todayIso} />
<DateField label={t.report.day} value={day} onChange={setDay} minValue={openedOn} />
```

### `AmountField`

Money. The unit is the caller's (`unit="toman"` or `"rial"`, required): it is shown after the figure and
said with the label («مبلغ تومان»), so a ×10 slip between toman and rial is visible. Digits are grouped
as they are typed («۱٬۲۵۰٬۰۰۰»), with the caret kept after the digit just typed; Persian, Arabic and Latin
digits, separators and a pasted unit word are read. The value is a whole number, or `undefined` while
the box is empty: no fractions, no floats. It shows what its owner holds without writing back: a money string such as PAYNYX's rial (`'1250000'`), `null`, a fraction (its whole part) or a number past fifteen digits; it writes a whole number once the person edits, so a form that keeps money as text turns it back with `String(value)`. `minValue` defaults to `1` (no zero, no negative); `0` allows
zero, a negative allows a debt and then asks for the full keyboard (a phone's numeric pad has no minus),
otherwise the numeric one. `maxValue` bounds it. In an `ActionForm` it posts the whole number and the
browser's check says «کمتر از ۱ تومان پذیرفته نیست.»; with `FormRoot` or controlled the field says the
same when it is left out of range, and the schema or the owner decides whether the form is sent.

```tsx
<AmountField name="price" label={t.link.price} unit="toman" maxValue={500_000_000} />
<AmountField label={t.bank.balance} unit="rial" minValue={-1_000_000_000} value={balance} onChange={setBalance} />
```

A pasted figure in the other unit, or one beside other digits, is refused: the box is emptied and the field
says what to write; points between whole
groups of three («200.000») group the figure.

### `PhoneField`

An Iranian mobile number, left to right inside the right-to-left form, a `tel` box with
`autocomplete="tel"` and the telephone keyboard. Whatever is typed or pasted (`+98`, `0098`, `98`, a
leading zero or none, Persian or Arabic digits, spaces, dashes, brackets) becomes one form, the caller's
`format`: `"e164"` (`+989121234567`, the default) or `"local"` (`09121234567`). Until it is a mobile number
the value is what was typed, in Latin digits, so a schema can say what is wrong; a native form says
«شمارهٔ همراه درست نیست؛ مثلاً ۰۹۱۲۱۲۳۴۵۶۷».

```tsx
<PhoneField name="mobile" label={t.profile.mobile} format="local" />
```

The field reads what it is given with `normalizeMobile` (server-safe): `normalizeMobile(text, format)` returns the
number in that form or `undefined`. A value the field shows but has not rewritten yet (a default of
`'+98 912 123 4567'`) is still that text in the form, so a schema that should take what the field takes
calls it too: `z.string().transform((text) => normalizeMobile(text, 'e164')).pipe(z.string())`.

### `CodeField`

A one-time code of `length` digits (6) in one box: `autocomplete="one-time-code"` (the phone offers the
code from the SMS), the numeric keyboard, left to right, drawn as a cell per digit. A paste fills
it, whatever surrounds the digits («کد شما: ۴۸۲۹۱۷»); Persian digits count; nothing past `length` is
taken. `onComplete(code)` is called once when the last digit arrives, and again only for a code completed
anew. The value is the code's Latin digits. One input, not an input per digit: a paste and the SMS offer land
whole, and a screen reader reads one field; the cells are its drawing, hidden from a screen reader.

```tsx
<CodeField name="code" label={t.login.code} onComplete={() => void submit()} />
```

### `FileField`

Picked or dropped files; no upload here. The pick button («انتخاب فایل», `chooseLabel`) opens the
device's picker, and on a desktop files can be dropped on the box too. What it takes is said in words
under the button and read with it: `acceptedTypes` (MIME types or extensions: «قالب‌های پذیرفته: PNG یا
PDF»), `maxSize` in bytes («حداکثر ۵ مگابایت برای هر فایل»), `maxFiles` (1 by default; a new pick then
replaces the file). Each chosen file is listed with its size and a remove button named after it («حذف
receipt.pdf»); a file that is not taken is listed with its reason (wrong type, too big, past the count),
announced, until dismissed. The value is the `File[]` chosen; the caller uploads them (on submit, or as
they are chosen). A native form posts the files under `name` and asks «فایلی انتخاب کنید.» when it is
required and empty.

```tsx
<FileField name="receipts" label={t.entry.receipts} acceptedTypes={['image/*', 'application/pdf']} maxSize={5 * 1024 * 1024} maxFiles={3} />
```

`showPreview` shows each chosen picture; `transformFile` makes each picked file into the one to take before it
is checked (a large photo drawn smaller), with the button busy meanwhile.

### Digits and amounts

The helpers the fields use, for a screen that shows a figure the same way (server-safe):
`toLatinDigits` («۰۹۱۲» to `0912`), `toPersianDigits`, `parseAmount` (the whole number in typed or pasted
text, or `undefined`), `formatNumber` (grouped Persian digits, «۱٬۲۵۰»), `formatAmount` (a value and its unit,
«۱٬۲۵۰٬۰۰۰ تومان») and `formatFileSize` (bytes, «۱٫۲ مگابایت»).

```tsx
<KeyValueList items={[{ label: t.invoice.total, value: formatAmount(invoice.total, 'toman'), numeric: true }]} />
```

### `DateRangeField`

A range of days in the Persian calendar with Persian digits (HeroUI's date range picker and range calendar under
`fa-IR-u-ca-persian`), wrapped as `DateTimeField` is. The value is `DateRangeValue`, `{ start, end }` as Gregorian
`YYYY-MM-DD`, or `{ start: '', end: '' }` for none, which is what a form validates and converts; the field
shows the same days in the Persian calendar. It works in a form (`name`, the value is the object) or controlled
(`value`, `onChange`, `errorMessage`), like every field. `calendarLabel` (the popover) and `clearLabel` (the
button that empties it, shown while there is a range) default to «تقویم» and «پاک کردن»; a native form posts
the two ends as `<name>.start` and `<name>.end`. The calendar's month buttons, year
button and the names of the two ends come from Nasim's Persian dictionary. The month buttons are Nasim's own
chevrons, turned in a right-to-left page.

`presets` are the app's quick choices under the field as a segmented group (`DateRangePreset`: `{ id, label, start,
end }`, so the app works out «امروز», «۷ روز», «این ماه» from its own date and its own words); `presetsLabel` names
the group (a radio group: arrow keys move between them). The preset whose days are the field's value is
chosen; pressing it again changes nothing, and picking other days in the calendar leaves none chosen. The
presets share the field's `isDisabled` and keep a 44px target on a coarse pointer. The group is HeroUI's
`ToggleButtonGroup`.

```tsx
const presets: DateRangePreset[] = [
  { id: 'today', label: t.range.today, start: iso(today), end: iso(today) },
  { id: 'week', label: t.range.week, start: iso(daysAgo(6)), end: iso(today) },
];

<DateRangeField label={t.report.period} value={period} onChange={setPeriod} calendarLabel={t.report.calendar} clearLabel={t.report.clear} presets={presets} presetsLabel={t.report.presets} />;
```

### `MultiSelect`

Several of a list's options, for facet-like choices such as the panels a service may use: a combo box that searches
as the person types and keeps choosing (HeroUI's `ComboBox` with `selectionMode="multiple"`, its list marking what
is chosen and a «موردی پیدا نشد.» when nothing matches), and what is chosen below it as tags (`TagGroup`), each
with its own remove button and one «پاک کردن همه». `options` are `{ value, label, isDisabled? }`; the value is the
array of the chosen `value`s in the order they were chosen (in a form by `name`, or controlled with `value`,
`onChange` and `errorMessage`; undefined counts as none). Remove buttons are named «حذف» followed by the tag (HeroUI's
own is English), Delete and Backspace remove the focused tag, `placeholder` defaults to «جست‌وجو و انتخاب»,
`isDisabled` disables the box, the tags and the clear button together, and under a coarse pointer a remove
button keeps its look but has a 44px hit area (`tokens.css`). The words are `t.multiSelect`.
The tags sit right under the box, before its help and message. The list opens on a press, its arrow,
Alt+Down or typing, never on focus alone (a refused submit focuses the field and leaves its message in
view). While the list is open the page behind it is hidden from a screen reader, as with any popover.

```tsx
<MultiSelect name="panels" label={t.service.panels} description={t.service.panelsHint} options={panels.map((panel) => ({ value: panel.id, label: panel.name }))} />
<MultiSelect label={t.filters.panels} value={panelIds} onChange={setPanelIds} options={panelOptions} placeholder={t.filters.searchPanels} />
```

### `HexColorPicker`

A swatch button that opens a colour area, a hue slider and a row of ready-made colours, and reports an
upper-case `#RRGGBB`. Controlled only: `value`, `onChange`, `presets`, `fallback` (what it opens on when
`value` is not a colour) and the names `label`, `hueLabel`, `presetsLabel` and `hexLabel` (the box
where a code is typed or pasted, «کد رنگ» by default).

```tsx
<HexColorPicker value={brand} onChange={setBrand} label={t.brand.pick} hueLabel={t.brand.hue} presetsLabel={t.brand.presets} presets={PRESETS} fallback="#0b905d" />
```

## Primitives

Straight re-exports from HeroUI unless marked. Use them with HeroUI's compound anatomy; the
HeroUI docs for 3.2.8 apply, except where a note says otherwise.

Wrapped, with Persian defaults or fixes:

| Export                | What the wrapper adds                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `Spinner`             | `aria-label` in Persian. Inside a button: `<Spinner color="current" size="sm" />`.                                                        |
| `CloseButton`         | `aria-label` in Persian.                                                                                                                  |
| `Select`              | Persian placeholder. Parts: `Select.Trigger`, `.Value`, `.Indicator`, `.ClearButton`, `.Popover`.                                         |
| `LinkButton`          | A router-aware link styled as a button: `variant`, `size`, `fullWidth`, `isIconOnly`; `target="_blank"` adds `rel="noopener noreferrer"`. |
| `Dropdown`, `Popover` | HeroUI's menu and popover, registered as a layer while open, so the host's Back closes them first. Every part and prop is HeroUI's.       |

Re-exported:

| Export                                                                | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Button`                                                              | `variant`, `size`, `isPending` (pass a render function child to show a `Spinner`)                                                                                                                                                                                                                                                                                                                                                                                                    |
| `ButtonGroup`                                                         | Joins buttons.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `Alert`                                                               | `Alert.Indicator`, `.Content`, `.Title`, `.Description`. No close part.                                                                                                                                                                                                                                                                                                                                                                                                              |
| `Avatar`, `Badge`                                                     | `Badge.Anchor` places a badge on an avatar.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `Card`                                                                | `Card.Header`, `.Title`, `.Description`, `.Content`, `.Footer`.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `Chip`                                                                | `color`, `variant="soft"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `Checkbox`, `Input`, `TextArea`, `Label`, `Description`, `FieldError` | Field parts; use `TextField` and friends for forms.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `ColorPicker`, `ColorArea`, `ColorSlider`, `ColorSwatch`              | A colour chosen by eye: `ColorPicker` (`value` as `#rrggbb` or a `Color`, `onChange(color)`) holds `.Trigger` (a `ColorSwatch` of its colour) and `.Popover` with a `ColorArea` (`colorSpace="hsb"`, `xChannel="saturation"`, `yChannel="brightness"`, `.Thumb`) and a hue `ColorSlider` (`.Track`, `.Thumb`). Name the trigger, the area and the slider with `aria-label`. `color.toString("hex")` is upper case. React Aria's colour names and labels are Persian (`t.reactAria`). |
| `Disclosure`, `DisclosureGroup`                                       | Expandable sections.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `ListBox`                                                             | A list of options; `ListBox.Item` takes `id` and `textValue`.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `Link`                                                                | Text link; navigates in-app through `NasimApp`'s router; one to another site or a new tab marks itself.                                                                                                                                                                                                                                                                                                                                                                              |
| `Meter`, `ProgressBar`                                                | Usage and progress bars.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `Separator`, `Skeleton`, `Surface`                                    | Layout and loading shapes.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `Switch`                                                              | An on/off setting that acts at once (auto-renew). In a form use `SwitchField`.                                                                                                                                                                                                                                                                                                                                                                                                       |
| `Tooltip`                                                             | Put the trigger directly inside: `<Tooltip><Button>…</Button><Tooltip.Content>…</Tooltip.Content></Tooltip>`.                                                                                                                                                                                                                                                                                                                                                                        |
| `toast`                                                               | `toast("…")`, `toast.success`, `toast.danger`. An action button does not close its toast: call `toast.close(id)` in `onPress`.                                                                                                                                                                                                                                                                                                                                                       |
| `useMediaQuery`, `useOverlayState`                                    | Hooks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

Their props types, for an app that wraps one (an app does not import `@heroui/react`): `AlertProps`,
`AvatarProps`, `BadgeProps`, `ButtonProps`, `ButtonGroupProps`, `CardProps`, `ChipProps`,
`DisclosureProps`, `DisclosureGroupProps`, `DropdownProps`, `LinkProps`, `PopoverProps`,
`PopoverContentProps`, `SeparatorProps`, `SurfaceProps`, `TooltipProps` and `TooltipContentProps`, with
`Key` and `Color`.

### Not exported yet

HeroUI words some labels itself, in English. Three of those are named in Persian inside a Nasim part, and
HeroUI's own components stay behind it: `Tabs` (its scroll buttons; use Nasim's `Tabs`), the calendar (its year
button and month buttons, named and turned inside Nasim; use `DateTimeField` or `DateRangeField`) and `Tag`
(its remove button says «Remove tag»; use `MultiSelect`, which names it in Persian), so HeroUI's `Tabs`,
`Calendar`, `RangeCalendar`, `DatePicker`, `DateRangePicker`, `TimeField`, `ComboBox`, `TagGroup` and `Tag` are
not exported. These still wait for a Persian wrapper before first use: `Pagination` (`DataTable`'s numbered
pages are built on it, named in Persian there, and `Pager` is the simple control) and `Autocomplete`. When you
add one, check it with the language switched to Persian and with axe.

## Strings

`src/strings/` holds only the words Nasim itself shows: `t.common` (close, cancel, retry, copy and the
like), `t.state` (the error state), `t.stepper`, `t.sortableList`, `t.secret` (the secret field's chip, actions and eye),
`t.trend` (a change in words), `t.validation` (what a native form says when the browser's check fails), `t.calendar` (the date fields' words), `t.amount` (the money units; the phone, code and file fields keep their words in `strings/fields.ts`, so a page without them does not load them), `t.areaChart` (the chart's keyboard hint and «بدون داده»), `t.breadcrumbs` and `t.kbd` (the landmark's name and the key names), `t.multiSelect` (the placeholder, the remove and clear buttons and the empty list), `t.bank` and `t.bankCard` (the bank names and the card's labels), `t.usageBar` (the bar's status words), `t.viewer` (the viewer's controls and states), `t.toast`, and `t.reactAria` (React Aria's dictionary).
`t.common`, `t.state`, `t.validation` and `t.toast` live in `strings/base.ts` (the toast region's three
words in `strings/toast.ts`): the parts every page may draw (a field's message, a skeleton, the offline
banner, the provider's toasts and React Aria's dictionary) import those modules, not `t`, so a page with
one plain field does not download every part's words.
A screen's own copy is the app's: it reaches a component as a prop, and the screen reads it from its own
strings module. A theme picker, for one, says «روشن» and «تیره» in the app's words.

Keep Persian copy short, friendly and actionable (what happened, what to do next), and keep
zero-width non-joiners where the script needs them («می‌شود», «پیش‌فرض»).

## Adding a component

1. Read HeroUI's page and demos for it. Wrap it in `primitives/` only to add a Persian default or
   a fix; otherwise re-export it from `primitives/index.ts`.
2. A composite goes in `composites/`, a form field in `forms/`: one idea per file (split it when it
   stops being one, not at a line count), variants with `tv`, copy from `t`.
3. Export it from `index.ts`, document it here, add its strings, and note it under `## Unreleased` in
   `CHANGELOG.md`. Give it an example in `examples/<part>/` and a page in `docs/` (`since: unreleased`),
   then regenerate the manifest: `docs/NASIM-DOCS.md` «Adding a page».
4. Test it in `__tests__/`: render in light and dark with `renderNasim` and check
   `expectNoViolations`; add keyboard and Persian-label assertions where they apply.
5. `bunx nx run-many -t typecheck test -p @nyxon/nasim` and `bunx prettier --check libs/nasim`. A comment
   is one line of at most 100 characters that says why.
6. A module that holds state, effects, context or an event handler starts with `'use client'`; one that
   only draws from its props does not, so a Server Component can render it (see Setup).
