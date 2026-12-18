'use client';

import { Button } from '../primitives';
import { formatNumber, t } from '../strings';
import type { RowSelection } from './selection';

// Over a list whose rows are chosen: the Gmail line that widens a page's selection to every matching
// row, and the reason the other rows are locked. A polite status, there before it has words to say.
export function SelectionNote({
  selection,
  total,
  isPageChosen,
  pageCount,
  maxSelected,
  onSelectAllMatching,
  onClear,
}: {
  selection: RowSelection | undefined;
  total: number | undefined;
  isPageChosen: boolean;
  pageCount: number;
  maxSelected: number | undefined;
  onSelectAllMatching: (() => void) | undefined;
  onClear: () => void;
}) {
  const size = selection === 'all' ? Infinity : (selection?.size ?? 0);
  const canWiden =
    onSelectAllMatching !== undefined &&
    total !== undefined &&
    total > pageCount &&
    (maxSelected === undefined || total <= maxSelected);
  let words: string | null = null;
  let action: { label: string; onPress: () => void } | null = null;
  if (selection === 'all' && total !== undefined) {
    words = t.table.allChosen(formatNumber(total));
    action = { label: t.table.clearSelection, onPress: onClear };
  } else if (maxSelected !== undefined && size >= maxSelected) {
    words = t.table.selectionCap(formatNumber(maxSelected));
  } else if (isPageChosen && canWiden) {
    words = t.table.pageChosen(formatNumber(pageCount));
    action = {
      label: t.table.chooseAllMatching(formatNumber(total)),
      onPress: onSelectAllMatching,
    };
  }
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl bg-surface-secondary px-3 py-2 text-sm empty:hidden"
    >
      {words ? <span>{words}</span> : null}
      {action ? (
        <Button
          size="sm"
          variant="ghost"
          className="pointer-coarse:min-h-11 pointer-coarse:min-w-11"
          onPress={action.onPress}
        >
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}
