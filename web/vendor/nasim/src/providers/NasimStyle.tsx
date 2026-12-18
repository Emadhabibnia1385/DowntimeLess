// No 'use client': in a Server Component the accent maths stays on the server, and React hoists
// the stylesheet into <head> (on the server and in a client render alike).
import type { Palette } from '../palette';
import { nasimDocument } from './document';

// A short key of the CSS: two palettes or accents on one page do not dedupe into the first.
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33) ^ text.charCodeAt(i);
  return (h >>> 0).toString(36);
}

/** The product's palette and the tenant's accent as one stylesheet; nothing when neither is given. */
export function NasimStyle({
  palette,
  accent,
  nonce,
}: {
  palette?: Palette;
  accent?: string;
  /** The page's Content-Security-Policy nonce, for a nonce-based `style-src`. */
  nonce?: string;
}) {
  const { css } = nasimDocument({ palette, accent });
  if (!css) return null;
  // React writes a nonce on a stylesheet it hoists only when the renderer was given a style nonce,
  // which Next does not pass (it passes the script nonce). With a nonce the sheet is rendered in
  // place instead, so put it in <head> (NasimDocument does); the browser hides the attribute after
  // load, hence no hydration warning for it.
  if (nonce)
    return (
      <style nonce={nonce} suppressHydrationWarning>
        {css}
      </style>
    );
  return (
    <style href={`nasim-${hash(css)}`} precedence="high">
      {css}
    </style>
  );
}
