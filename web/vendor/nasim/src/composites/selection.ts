/** Row ids, or every row that matches the list's search and filters, on every page. */
export type RowSelection = ReadonlySet<string> | 'all';

export function isChosen(selection: RowSelection | undefined, id: string) {
  return selection === 'all' || Boolean(selection?.has(id));
}

/**
 * The selection after the rows of one page changed to `onPage`: ids chosen on other pages stay, and new
 * ones are added only while there is room under `max`. Leaving "all" keeps the page's rows.
 */
export function mergePage(
  selection: RowSelection | undefined,
  pageIds: readonly string[],
  onPage: ReadonlySet<string>,
  max?: number,
): Set<string> {
  const page = new Set(pageIds);
  const before = selection === 'all' ? page : (selection ?? new Set<string>());
  const next = new Set(
    selection === 'all' ? [] : [...before].filter((id) => !page.has(id)),
  );
  for (const id of pageIds) if (onPage.has(id) && before.has(id)) next.add(id);
  for (const id of pageIds)
    if (
      onPage.has(id) &&
      !before.has(id) &&
      (max === undefined || next.size < max)
    )
      next.add(id);
  return next;
}
