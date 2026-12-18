import type { ReactNode } from 'react';

/** The direction a column's values read in, whatever the table's own. */
export type CellDir = 'ltr' | 'rtl';

// A column's value in its own direction: an isolated island, so an id or a link reads left to right
// inside a right-to-left table (and Persian words right to left inside a left-to-right one), while the
// cell's alignment stays the table's. A left-to-right value takes LtrText's rule (`.nasim-ltr`: isolated,
// its digits as typed), so a column of ids looks exactly like an id anywhere else.
export function DirCell({
  dir,
  children,
}: {
  dir: CellDir | undefined;
  children: ReactNode;
}) {
  if (!dir) return children;
  return (
    <span
      dir={dir}
      translate={dir === 'ltr' ? 'no' : undefined}
      className={dir === 'ltr' ? 'nasim-ltr' : undefined}
    >
      {children}
    </span>
  );
}
