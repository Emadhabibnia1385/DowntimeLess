/// <reference path="./react-aria-i18n.d.ts" />
import { LocalizedStringDictionary } from '@internationalized/string';
import enUS from 'react-aria-components/i18n/en-US';
import { reactAria } from '../strings/react-aria';
import { areReactAriaServerStringsKept } from './serverStringsSwitch';

// React Aria has no override API: its strings global holds every package, so Persian overlays it.
const LOCALE = Symbol.for('react-aria.i18n.locale');
const STRINGS = Symbol.for('react-aria.i18n.strings');

type Dictionary = Record<string, Record<string, unknown>>;

export function buildPersianStrings(): Dictionary {
  const persian: Dictionary = reactAria;
  const merged: Dictionary = {};
  for (const [pkg, english] of Object.entries(enUS)) {
    merged[pkg] = { ...english, ...persian[pkg] };
  }
  // Upstream asks for "link-preview" but ships the strings under "previewtrigger".
  merged['@react-aria/link-preview'] ??=
    merged['@react-aria/previewtrigger'] ?? {};
  return merged;
}

const SERVER = Symbol.for('nasim.reactAria.serverStrings');

// `getGlobalDictionaryForPackage` returns null without a window, and React Aria's own dictionaries have
// no fa-IR, so a server render fell back to en-US while the browser rendered Persian: a hydration
// mismatch that React leaves in the attributes. Answering the lookup the window answers in a browser
// makes both say the same. It is process-wide, like the window global: one Nasim app, one locale. A server
// that renders other pages too switches it off (`keepReactAriaServerStrings`), read at every lookup.
function installOnServer(): void {
  const host = LocalizedStringDictionary as unknown as Record<
    symbol | 'getGlobalDictionaryForPackage',
    unknown
  >;
  if (host[SERVER]) return;
  host[SERVER] = true;
  const original = LocalizedStringDictionary.getGlobalDictionaryForPackage;
  const persian = new Map(
    Object.entries(buildPersianStrings()).map(([pkg, strings]) => [
      pkg,
      new LocalizedStringDictionary({ 'fa-IR': strings } as never, 'fa-IR'),
    ]),
  );
  host.getGlobalDictionaryForPackage = (pkg: string) =>
    (areReactAriaServerStringsKept() ? undefined : persian.get(pkg)) ??
    original.call(LocalizedStringDictionary, pkg);
}

/** Call before the first React Aria component renders; later calls do nothing. */
export function installReactAriaStrings(): void {
  if (typeof window === 'undefined') {
    installOnServer();
    return;
  }
  const target = window as unknown as Record<symbol, unknown>;
  if (target[STRINGS]) return;
  try {
    target[LOCALE] = 'fa-IR';
    target[STRINGS] = buildPersianStrings();
  } catch {
    // Read-only window: React Aria keeps its English strings.
  }
}
