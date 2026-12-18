import type { ReactNode } from 'react';

type LtrTextProps = {
  /** The value as typed: an id, a username, an address, a link, a hash, a card number. */
  children: ReactNode;
  /** In the monospace face: codes and hashes whose characters must be told apart (0 and O, l and 1). */
  mono?: boolean;
  /** Keeps one line and cuts the middle, so both ends of a long value stay readable. Needs a string. */
  truncate?: boolean;
  className?: string;
};

// The last characters tell one link, hash or address from the next, so the cut is before them.
const TAIL = 8;

// A Latin value inside Persian: an isolated left-to-right island (the bidi algorithm cannot move it, nor it
// the sentence around it) whose digits are drawn as typed, not as the page's Persian ones. The look lives
// in tokens.css as `.nasim-ltr`, so a cell or a field's value can carry the same rule without this part.
export function LtrText({ children, mono, truncate, className }: LtrTextProps) {
  const classes = ['nasim-ltr', mono && 'font-mono', className]
    .filter(Boolean)
    .join(' ');
  // By code point: an emoji or another surrogate pair at the cut is never drawn as two halves.
  const chars =
    truncate && typeof children === 'string' ? Array.from(children) : [];
  if (chars.length > TAIL * 2) {
    // The split is only in the markup: copying, finding and reading aloud still get the whole value.
    return (
      <span dir="ltr" translate="no" className={`${classes} nasim-ltr-cut`}>
        <span>{chars.slice(0, -TAIL).join('')}</span>
        {chars.slice(-TAIL).join('')}
      </span>
    );
  }
  return (
    <span dir="ltr" translate="no" className={classes}>
      {children}
    </span>
  );
}
