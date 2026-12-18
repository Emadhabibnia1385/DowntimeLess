'use client';

import { Checkbox, Label } from '@heroui/react';
import { isValidElement, type ReactNode, useId, useState } from 'react';
import { tv } from 'tailwind-variants';
import { ChevronDownIcon } from '../icons';
import { Button } from '../primitives';
import { t } from '../strings';
import { DirCell } from './cellDir';
import type { DataColumn } from './DataTable';
import { RowActions } from './RowActions';
import { isChosen, mergePage, type RowSelection } from './selection';

const cardStyles = tv({
  slots: {
    // One surface, a rule between rows: a phone list reads as a list, not as a pile of cards.
    list: 'divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface',
    card: 'relative flex flex-col',
    head: 'relative flex items-start gap-2 px-3 py-2',
    main: 'flex min-w-0 flex-1 flex-col gap-1',
    // The title shares its line with the row's controls; the summary gets the whole next line.
    top: 'flex min-h-10 items-center gap-2',
    title: 'min-w-0 flex-1 break-words font-medium',
    summaries: 'flex flex-wrap items-center gap-x-3 gap-y-1.5 pb-1',
    // As wide as its content, never narrower than a usage bar needs to read.
    summary: 'flex min-w-24 max-w-full items-center',
    // A content-wide box at the start of its line: a left-to-right value cannot drift to the far edge.
    fit: 'min-w-0 max-w-full',
    // Small controls are 32px tall beside a 24px title line: the negative margin keeps the row even.
    kebab: 'relative z-10 -my-1 shrink-0 pointer-coarse:my-0',
    // Its own 44px on a coarse pointer, beside the menu's: two even targets, not overlapping hit areas.
    expander: 'pointer-coarse:size-11',
    chevron: 'shrink-0 transition-transform motion-reduce:transition-none',
    // A press anywhere on the row opens (or expands) it: the button is stretched over the row, and what
    // else is pressable (the checkbox, the actions) sits above it.
    open: 'absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--focus)',
    raised: 'relative z-10',
    details: 'flex flex-col gap-3 px-3 pb-3',
    fields:
      'grid grid-cols-[fit-content(40%)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm',
    field: 'col-span-2 grid grid-cols-subgrid items-baseline',
    label: 'min-w-0 break-words text-xs text-muted',
    value: 'flex min-w-0 break-words',
    actions: 'relative z-10 flex flex-wrap gap-2 border-t border-border pt-3',
    // 44px on a coarse pointer: the box stays small, its label is the hit area.
    box: 'min-h-10 pointer-coarse:min-h-11 pointer-coarse:min-w-11 items-center justify-center',
    selectAll: 'flex items-center px-1 pb-2',
  },
  variants: {
    isSelected: {
      true: { card: 'bg-accent-soft' },
    },
    isOpen: {
      true: { chevron: 'rotate-180' },
    },
  },
});

const slots = cardStyles();

// Keep every control accepted by DataTable above the row's stretched action.
const pressables =
  '[&_a]:relative [&_a]:z-10 [&_button]:relative [&_button]:z-10 [&_input]:relative [&_input]:z-10 [&_select]:relative [&_select]:z-10 [&_textarea]:relative [&_textarea]:z-10 [&_label]:relative [&_label]:z-10 [&_summary]:relative [&_summary]:z-10 [&_[role=button]]:relative [&_[role=button]]:z-10 [&_[role=link]]:relative [&_[role=link]]:z-10 [&_[role=checkbox]]:relative [&_[role=checkbox]]:z-10 [&_[role=switch]]:relative [&_[role=switch]]:z-10 [&_[role=menuitem]]:relative [&_[role=menuitem]]:z-10';

type CardsProps<T> = {
  ariaLabel: string;
  /**
   * The id of the heading this list sits under (a group's): the list is named by it, and has no
   * select-all of its own, as the table draws one above all its groups.
   */
  labelledBy?: string;
  columns: readonly DataColumn<T>[];
  rows: readonly T[];
  getRowId: (row: T) => string;
  isBusy?: boolean;
  selectedKeys?: RowSelection;
  onSelectionChange?: (keys: Set<string>) => void;
  maxSelected?: number;
  isRowSelectable?: (row: T) => boolean;
  onRowAction?: (id: string) => void;
};

type Cell = { id: string; cell: ReactNode };

// What a row can do, split by weight: a row menu (`isRowMenu`, or a bare `RowActions`) is one small
// control and rides in the row's header; anything else is a real button and keeps the footer.
function actionCells<T>(columns: readonly DataColumn<T>[], row: T) {
  const compact: Cell[] = [];
  const buttons: Cell[] = [];
  for (const column of columns) {
    const cell = column.cell(row);
    if (cell === null || cell === undefined || cell === false) continue;
    const isMenu =
      column.isRowMenu === true ||
      (isValidElement(cell) && cell.type === RowActions);
    (isMenu ? compact : buttons).push({ id: column.id, cell });
  }
  return { compact, buttons };
}

// Which fields a row shows at once and which wait behind its expander.
function splitFields<T>(fields: readonly DataColumn<T>[]) {
  if (fields.some((column) => column.cardSummary)) {
    return {
      summary: fields.filter((column) => column.cardSummary),
      shown: [],
      folded: fields.filter((column) => !column.cardSummary),
    };
  }
  return fields.length <= 3
    ? { summary: [], shown: fields, folded: [] }
    : { summary: [], shown: fields.slice(0, 2), folded: fields.slice(2) };
}

// The footer of a row: a row with nothing to do (a revoked key) gets no empty bar with a rule above it.
function CardFooter({ cells }: { cells: readonly Cell[] }) {
  if (!cells.length) return null;
  return (
    <div data-slot="card-footer" className={slots.actions()}>
      {cells.map(({ id, cell }) => (
        <span key={id} className="contents">
          {cell}
        </span>
      ))}
    </div>
  );
}

function Fields<T>({
  columns,
  row,
}: {
  columns: readonly DataColumn<T>[];
  row: T;
}) {
  // A column with nothing for this row (a group's own column, under a product) is no field: a label
  // over a blank read as a missing value.
  const filled = columns.flatMap((column) => {
    const value = column.cell(row);
    return value === null || value === undefined || value === ''
      ? []
      : [{ column, value }];
  });
  if (!filled.length) return null;
  return (
    <dl className={slots.fields()}>
      {filled.map(({ column, value }) => (
        <div key={column.id} className={slots.field()}>
          <dt className={slots.label()}>{column.header}</dt>
          <dd className={slots.value({ className: pressables })}>
            <div className={slots.fit()}>
              <DirCell dir={column.dir}>{value}</DirCell>
            </div>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SelectAll({
  total,
  chosen,
  onChange,
}: {
  total: number;
  chosen: number;
  onChange: (isSelected: boolean) => void;
}) {
  return (
    <div className={slots.selectAll()}>
      <Checkbox
        isSelected={total > 0 && chosen === total}
        isIndeterminate={chosen > 0 && chosen < total}
        isDisabled={total === 0}
        onChange={onChange}
      >
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label>{t.table.selectAll}</Label>
        </Checkbox.Content>
      </Checkbox>
    </div>
  );
}

function Card<T>({
  columns,
  row,
  isSelected,
  isLocked,
  onToggle,
  onOpen,
}: {
  columns: readonly DataColumn<T>[];
  row: T;
  isSelected: boolean;
  /** Cannot be chosen: the checkbox is drawn disabled. */
  isLocked: boolean;
  onToggle?: (isSelected: boolean) => void;
  onOpen?: () => void;
}) {
  const titleId = useId();
  const boxId = useId();
  const expanderId = useId();
  const detailsId = useId();
  const [isOpen, setOpen] = useState(false);
  // A screen without a row header: the first column a card shows, never the actions or a hidden one.
  const title =
    columns.find((column) => column.isRowHeader) ??
    columns.find((column) => !column.isActions && !column.hideOnCard);
  const { compact, buttons } = actionCells(
    columns.filter((column) => column.isActions),
    row,
  );
  const { summary, shown, folded } = splitFields(
    columns.filter(
      (column) => column !== title && !column.isActions && !column.hideOnCard,
    ),
  );
  const expandable = folded.length > 0;
  const toggle = () => setOpen((open) => !open);
  // Without a detail to open, a press on the row unfolds it; the chevron stays the keyboard's control.
  const press = onOpen ?? (expandable ? toggle : undefined);
  return (
    <li
      data-selected={isSelected || undefined}
      data-expanded={expandable ? isOpen : undefined}
      className={slots.card({ isSelected })}
    >
      <div data-slot="card-header" className={slots.head()}>
        {onToggle ? (
          <Checkbox
            aria-label={t.table.selectRow}
            aria-labelledby={`${boxId} ${titleId}`}
            id={boxId}
            isSelected={isSelected}
            isDisabled={isLocked}
            onChange={onToggle}
            className={slots.box({ className: slots.raised() })}
          >
            <Checkbox.Content>
              <Checkbox.Control>
                <Checkbox.Indicator />
              </Checkbox.Control>
            </Checkbox.Content>
          </Checkbox>
        ) : null}
        <div className={slots.main()}>
          <div className={slots.top()}>
            <div
              id={titleId}
              className={slots.title({ className: pressables })}
            >
              {title ? (
                <div className={slots.fit()}>
                  <DirCell dir={title.dir}>{title.cell(row)}</DirCell>
                </div>
              ) : null}
            </div>
            {compact.map(({ id, cell }) => (
              <div key={id} className={slots.kebab()}>
                {cell}
              </div>
            ))}
            {expandable ? (
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                id={expanderId}
                aria-label={t.table.details}
                aria-labelledby={`${expanderId} ${titleId}`}
                aria-expanded={isOpen}
                aria-controls={detailsId}
                className={slots.kebab({ className: slots.expander() })}
                onPress={toggle}
              >
                <ChevronDownIcon className={slots.chevron({ isOpen })} />
              </Button>
            ) : null}
          </div>
          {summary.length ? (
            <div className={slots.summaries()}>
              {summary.map((column, index) => (
                <div
                  key={column.id}
                  data-slot="card-summary"
                  // The last of several sits at the end edge, so the figures line up down the list.
                  className={slots.summary({
                    className: `${pressables} ${index > 0 && index === summary.length - 1 ? 'ms-auto justify-end' : ''}`,
                  })}
                >
                  <div className={slots.fit()}>
                    <DirCell dir={column.dir}>{column.cell(row)}</DirCell>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        {press ? (
          onOpen ? (
            <button
              type="button"
              aria-labelledby={titleId}
              className={slots.open()}
              onClick={press}
            />
          ) : (
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              className={slots.open()}
              onClick={press}
            />
          )
        ) : null}
      </div>
      {shown.length || (!expandable && buttons.length) ? (
        <div className={slots.details()}>
          <Fields columns={shown} row={row} />
          {expandable ? null : <CardFooter cells={buttons} />}
        </div>
      ) : null}
      {expandable ? (
        <div
          id={detailsId}
          data-slot="card-details"
          hidden={!isOpen}
          className={slots.details()}
        >
          <Fields columns={folded} row={row} />
          <CardFooter cells={buttons} />
        </div>
      ) : null}
    </li>
  );
}

export function DataCards<T>({
  ariaLabel,
  labelledBy,
  columns,
  rows,
  getRowId,
  isBusy,
  selectedKeys,
  onSelectionChange,
  maxSelected,
  isRowSelectable,
  onRowAction,
}: CardsProps<T>) {
  const ids = rows.map(getRowId);
  const locked = rows.map((row) => isRowSelectable?.(row) === false);
  const choosable = ids.filter((_, index) => !locked[index]);
  const chosen = choosable.filter((id) => isChosen(selectedKeys, id)).length;
  const isFull =
    maxSelected !== undefined &&
    (selectedKeys === 'all' || (selectedKeys?.size ?? 0) >= maxSelected);
  // Only this page's rows change: what was chosen on other pages stays.
  const setPage = (onPage: Iterable<string>) =>
    onSelectionChange?.(
      mergePage(selectedKeys, ids, new Set(onPage), maxSelected),
    );
  const change = (id: string, isSelected: boolean) => {
    const onPage = new Set(
      ids.filter((other) => isChosen(selectedKeys, other)),
    );
    if (isSelected) onPage.add(id);
    else onPage.delete(id);
    setPage(onPage);
  };
  return (
    <>
      {onSelectionChange && !labelledBy ? (
        <SelectAll
          total={choosable.length}
          chosen={chosen}
          onChange={(isSelected) => setPage(isSelected ? choosable : [])}
        />
      ) : null}
      <ul
        aria-label={labelledBy ? undefined : ariaLabel}
        aria-labelledby={labelledBy}
        aria-busy={isBusy || undefined}
        className={slots.list()}
        data-testid="data-cards"
      >
        {rows.map((row, index) => (
          <Card
            key={ids[index]}
            columns={columns}
            row={row}
            isSelected={isChosen(selectedKeys, ids[index]!)}
            isLocked={
              locked[index]! || (isFull && !isChosen(selectedKeys, ids[index]!))
            }
            onToggle={
              onSelectionChange
                ? (isSelected) => change(ids[index]!, isSelected)
                : undefined
            }
            onOpen={
              onRowAction
                ? () => {
                    const id = ids[index]!;
                    if (
                      onSelectionChange &&
                      (selectedKeys === 'all' || selectedKeys?.size) &&
                      !locked[index]
                    )
                      change(id, !isChosen(selectedKeys, id));
                    else onRowAction(id);
                  }
                : undefined
            }
          />
        ))}
      </ul>
    </>
  );
}
