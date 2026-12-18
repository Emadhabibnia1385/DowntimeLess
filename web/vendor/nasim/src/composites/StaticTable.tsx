import { tableVariants } from '@heroui/styles';
import { isValidElement, type ReactNode } from 'react';
import { LinkButton } from '../primitives/LinkButton';
import { type CellDir, DirCell } from './cellDir';

/** A column the server sorts by: its heading is a link to the list in the next order. */
export type StaticSortColumn = StaticColumn & {
  /** The list sorted by this column (`listHref(searchParams, { sort: toggleSort(sort, id) })`). */
  href: string;
  /** How the rows are ordered by it now; none when another column orders them. */
  sort?: 'ascending' | 'descending';
};

/** A column described by more than its heading: its direction, its alignment, a sort link. */
export type StaticColumn = {
  header: ReactNode;
  /**
   * The direction its values read in: `"ltr"` for ids, addresses and links in a right-to-left table,
   * `"rtl"` for Persian words in a left-to-right one. The alignment stays the table's.
   */
  dir?: CellDir;
  /** `"end"` for figures and amounts. */
  align?: 'start' | 'end';
  /** The list sorted by this column: the heading becomes a link (see `StaticSortColumn`). */
  href?: string;
  sort?: 'ascending' | 'descending';
};

type StaticTableProps = {
  /** Names the table and the region that scrolls it; screen readers read it, nobody sees it. */
  caption: string;
  /**
   * Column headings. The first heads the column of row headers. A heading, or a `StaticColumn` for a
   * direction, an alignment or a sort link (`StaticSortColumn`).
   */
  columns: readonly (ReactNode | StaticColumn)[];
  /** One cell per column; the first cell of a row is its header. */
  rows: readonly { id: string; cells: readonly ReactNode[] }[];
  /** Added to the `<table>`: a minimum width such as "min-w-[36rem]" keeps a wide table from squeezing. */
  className?: string;
};

const isColumn = (column: ReactNode | StaticColumn): column is StaticColumn =>
  typeof column === 'object' &&
  column !== null &&
  !isValidElement(column) &&
  'header' in column;

// Read-only rows for a page that is text, not a tool (a comparison, a support list): plain markup in
// HeroUI's table skin, so a Server Component draws it with no client JavaScript. A list a person works
// through (sorting, paging, keyboard grid) is DataTable.
export function StaticTable({
  caption,
  columns,
  rows,
  className,
}: StaticTableProps) {
  const slots = tableVariants({ variant: 'primary' });
  const described = columns.map((column) =>
    isColumn(column) ? column : undefined,
  );
  const align = (index: number) =>
    described[index]?.align === 'end' ? 'text-end' : undefined;
  return (
    // The frame's side inset lives inside the scroller, so it scrolls with the rows: on the frame it
    // showed at the start only, and the far side was cut flush (audit D16).
    <div className={slots.base({ className: 'px-0' })}>
      {/* A keyboard user can only scroll a wide table sideways if the region takes focus. */}
      <div
        className={slots.scrollContainer({ className: 'px-1' })}
        tabIndex={0}
        role="region"
        aria-label={caption}
      >
        <table className={slots.content({ className })}>
          <caption className="sr-only">{caption}</caption>
          <thead className={slots.header()}>
            <tr>
              {columns.map((column, index) =>
                isColumn(column) && column.href !== undefined ? (
                  <th
                    key={index}
                    scope="col"
                    aria-sort={column.sort ?? 'none'}
                    className={slots.column({ className: align(index) })}
                  >
                    <LinkButton
                      href={column.href}
                      variant="ghost"
                      size="sm"
                      className="-mx-2 gap-1 font-[inherit] text-inherit"
                    >
                      {column.header}
                      {column.sort ? (
                        <span aria-hidden="true">
                          {column.sort === 'ascending' ? '↑' : '↓'}
                        </span>
                      ) : null}
                    </LinkButton>
                  </th>
                ) : (
                  <th
                    key={index}
                    scope="col"
                    className={slots.column({ className: align(index) })}
                  >
                    {isColumn(column) ? column.header : column}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className={slots.body()}>
            {rows.map((row) => (
              <tr key={row.id} className={slots.row()}>
                {row.cells.map((cell, index) =>
                  index === 0 ? (
                    <th
                      key={index}
                      scope="row"
                      className={slots.cell({
                        className: `font-medium ${align(index) ?? 'text-start'}`,
                      })}
                    >
                      <DirCell dir={described[index]?.dir}>{cell}</DirCell>
                    </th>
                  ) : (
                    <td
                      key={index}
                      className={slots.cell({ className: align(index) })}
                    >
                      <DirCell dir={described[index]?.dir}>{cell}</DirCell>
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
