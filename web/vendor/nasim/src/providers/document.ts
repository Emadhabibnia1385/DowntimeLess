// What <html> and its stylesheet need before any client code runs: pure, so a Server Component, a
// static page's build or a test can call it, and the first byte already has the tenant's colours.
import { paletteCss, paletteSchemes, type Palette } from '../palette';
import { accentProperties } from './accent';
import type { ColorScheme, NasimTheme, SiteThemeOptions } from './themeMode';
import { nasimThemeScript, nasimThemeScriptFor } from './themeScript';

export { nasimThemeScript, nasimThemeScriptFor };
export type { NasimTheme };

export type NasimDocumentOptions = SiteThemeOptions & {
  theme?: NasimTheme;
  palette?: Palette;
  /** The tenant's brand colour, `#rrggbb`; anything else is ignored. */
  accent?: string;
  /** The tenant's font id (a `data-font` rule in fonts.css); none or `vazirmatn` is the default. */
  font?: string;
};

export type NasimDocumentAttributes = {
  className?: ColorScheme;
  'data-theme'?: ColorScheme;
  'data-font'?: string;
  /** The scheme is Telegram's: what the no-flash script reads. */
  'data-nasim-follow'?: 'telegram';
};

const DEFAULT_FONT = 'vazirmatn';

/**
 * The attributes for <html>, the stylesheet (palette, then the tenant accent fitted to it) and, for a
 * theme that is not fixed, the script that applies the saved choice (site) or Telegram's (telegram).
 * A fixed theme is in the attributes: nothing needs a script, and a dark device never paints it dark.
 */
export function nasimDocument({
  theme = 'site',
  palette,
  accent,
  font,
  defaultScheme,
  storageKey,
}: NasimDocumentOptions): {
  attributes: NasimDocumentAttributes;
  css: string;
  script?: string;
} {
  const attributes: NasimDocumentAttributes = {};
  // A fixed theme, or a website's own default: in the first byte either way.
  const named =
    theme === 'light' || theme === 'dark'
      ? theme
      : theme === 'site'
        ? defaultScheme
        : undefined;
  if (named) {
    attributes.className = named;
    attributes['data-theme'] = named;
  }
  if (theme === 'telegram') attributes['data-nasim-follow'] = 'telegram';
  if (font && font !== DEFAULT_FONT) attributes['data-font'] = font;
  const properties = accent
    ? accentProperties(accent, palette ? paletteSchemes(palette) : undefined)
    : [];
  const css = [
    palette ? paletteCss(palette) : '',
    properties.length
      ? `html{${properties.map(([name, value]) => `${name}:${value}`).join(';')}}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  if (theme === 'site')
    return { attributes, css, script: nasimThemeScriptFor(storageKey) };
  return theme === 'telegram'
    ? { attributes, css, script: nasimThemeScript }
    : { attributes, css };
}
