// A Server Component: the tenant's colours and font, and the saved theme, are on <html> from the
// server's first byte, and their maths stays on the server.
import type { ComponentProps, ReactNode } from 'react';
import type { Palette } from '../palette';
import { nasimDocument } from '../providers/document';
import { NasimStyle } from '../providers/NasimStyle';
import {
  type NasimTheme,
  parseThemeMode,
  type SiteThemeOptions,
} from '../providers/themeMode';

type NasimDocumentProps = Omit<ComponentProps<'html'>, 'children'> & {
  /** The page's `<body>`. */
  children: ReactNode;
  /** The same theme the app's `NasimApp` is given. Default `site`. */
  theme?: NasimTheme;
  /** The same `defaultScheme` the app's `NasimApp` is given: the scheme in the first byte. */
  defaultScheme?: SiteThemeOptions['defaultScheme'];
  /** The same `storageKey` the app's `NasimApp` is given: what the no-flash script reads. */
  storageKey?: string;
  palette?: Palette;
  /** The tenant's brand colour, `#rrggbb`. */
  accent?: string;
  /** The tenant's font id, a `data-font` rule in fonts.css. */
  font?: string;
  /** The page's Content-Security-Policy nonce: the script and the stylesheet carry it. */
  nonce?: string;
};

// A light or dark `data-theme` the app passes (the saved choice its layout read from the cookie)
// is the page's scheme; anything else is not a scheme and is left to the theme.
function passedScheme(html: Record<string, unknown>) {
  const mode = parseThemeMode(
    typeof html['data-theme'] === 'string' ? html['data-theme'] : undefined,
  );
  return mode === 'light' || mode === 'dark' ? mode : undefined;
}

// The root layout's <html> and <head>: lang, dir, the theme and font attributes, the stylesheet and,
// for a theme that is not fixed, the script that applies the saved or Telegram's scheme before the
// first paint. Every other attribute (className, data-contrast) is the app's and passes through, and
// so does a `data-theme` it reads from the cookie: it wins over the theme, with its class.
export function NasimDocument({
  children,
  theme,
  palette,
  accent,
  font,
  className,
  nonce,
  defaultScheme,
  storageKey,
  ...html
}: NasimDocumentProps) {
  const { attributes, script } = nasimDocument({
    theme,
    font,
    defaultScheme,
    storageKey,
  });
  const saved = passedScheme(html);
  const scheme = saved ?? attributes['data-theme'];
  const classes = [className, scheme].filter(Boolean).join(' ') || undefined;
  return (
    <html
      lang="fa"
      dir="rtl"
      {...html}
      className={classes}
      data-theme={scheme}
      data-font={attributes['data-font']}
      data-nasim-follow={attributes['data-nasim-follow']}
      // The script and the theme controller write the class and data-theme after the server did.
      suppressHydrationWarning
    >
      <head>
        {script ? (
          <script nonce={nonce} dangerouslySetInnerHTML={{ __html: script }} />
        ) : null}
        <NasimStyle palette={palette} accent={accent} nonce={nonce} />
      </head>
      {children}
    </html>
  );
}
