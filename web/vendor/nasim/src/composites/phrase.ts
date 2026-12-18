// A typed phrase is compared as a person means it, not as the keyboard spelled it: Arabic ي, ى and ك are
// the Persian ی and ک, Persian and Arabic digits are digits, the half-space and repeated spaces do not
// count, the ends are trimmed and Latin letters ignore case.
const FOLD: Record<string, string> = {
  ي: 'ی',
  ى: 'ی',
  ك: 'ک',
};

export function normalizePhrase(value: string): string {
  return (
    value
      .normalize('NFC')
      .replace(/[يىك]/g, (letter) => FOLD[letter] ?? letter)
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      // the half-space, the joiner and the direction marks are format characters (Cf)
      .replace(/\p{Cf}/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
  );
}

export function samePhrase(typed: string, expected: string): boolean {
  return normalizePhrase(typed) === normalizePhrase(expected);
}
