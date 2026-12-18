'use client';

import { Header, Label, ListBox, type Selection } from '@heroui/react';
import {
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { tv } from 'tailwind-variants';
import { AmountField } from '../forms/AmountField';
import { DateRangeField, type DateRangePreset } from '../forms/DateRangeField';
import { CloseIcon, FilterIcon, TickIcon } from '../icons';
import { isDay, rangeValue, readRange } from '../list/range';
import { Button, Popover } from '../primitives';
import { formatNumber, t } from '../strings';
import { formatAmount } from '../strings/digits';
import { BottomSheet } from './BottomSheet';
import { useToolbar } from './toolbarContext';
import { useIsNarrow } from './useIsNarrow';

export type FilterOption = { id: string; label: string };

type GroupBase = {
  id: string;
  /** «پنل» */
  label: string;
  /**
   * The filter lives outside the panel (status cards over the list): it is not listed there, but it is
   * counted on the button, shown as a chip and cleared with the rest. options still name its values.
   */
  isExternal?: boolean;
  /** The list state's values for this filter: spread `list.filterProps(id)`. */
  value: readonly string[];
  onChange: (value: string[]) => void;
};

/** A list of options, the default kind of group. */
export type FilterOptionsGroup = GroupBase & {
  type?: 'options';
  /** Flat options, or sections of options (a category and its products). Exactly one of the two. */
  options?: readonly FilterOption[];
  sections?: readonly {
    id: string;
    label: string;
    options: readonly FilterOption[];
  }[];
  /** Defaults to 'multiple'. */
  selectionMode?: 'single' | 'multiple';
};

/**
 * A range of days in the Persian calendar. Its one value is «YYYY-MM-DD..YYYY-MM-DD» (Gregorian), so it
 * rides in the same list state and address as an option list; `readRange` from `@nyxon/nasim/list`
 * gives the API its ends, and `useLocalList` filters by it as it is.
 */
export type FilterDateRangeGroup = GroupBase & {
  type: 'dateRange';
  /** Quick choices beside the calendar («۷ روز گذشته»); the screen works out their days. */
  presets?: readonly DateRangePreset[];
};

/** An amount between two figures, either end open. Its one value is «from..to», whole numbers. */
export type FilterAmountRangeGroup = GroupBase & {
  type: 'amountRange';
  /** The money the figures are in. */
  unit: 'toman' | 'rial';
};

export type FilterGroup =
  FilterOptionsGroup | FilterDateRangeGroup | FilterAmountRangeGroup;

export type FiltersProps = {
  /** Defaults to «فیلترها». */
  label?: string;
  groups: readonly FilterGroup[];
  /**
   * «پاک کردن همه» writes once through this. Without it each group's onChange([]) is called in turn,
   * which loses all but the last when the screen writes one state object from a snapshot.
   */
  onClearAll?: () => void;
  /**
   * How many rows the list holds with these filters (the request's total). On a phone the sheet's main
   * button then says «نمایش ۲۴ نتیجه» instead of «بستن», so the person knows what closing brings.
   */
  resultCount?: number;
};

const filters = tv({
  slots: {
    trigger: 'relative pointer-coarse:h-11',
    // The word stays on a phone: a bare funnel was a guess for the person (audit S8).
    word: '',
    // On the button's corner, so a count never widens the toolbar's row.
    badge:
      'absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs text-accent-foreground tabular-nums',
    popover: 'max-w-[min(calc(100vw-2rem),56rem)]',
    heading: 'text-sm font-semibold',
    groups: 'flex flex-col gap-5',
    group: 'flex min-w-0 flex-col gap-1.5',
    // One heading style for every group, a date field's own label included: the panel read as three
    // different hands when «تاریخ» was a field label and the rest small grey captions.
    groupLabel: 'px-2 text-sm font-semibold text-foreground',
    dateGroup:
      'px-2 [&_.label]:text-sm [&_.label]:font-semibold [&_.label]:text-foreground',
    list: '',
    item: 'group/option gap-2.5',
    // Every option wears its box, empty or ticked: a list of bare words did not read as a choice at
    // all (Seamless's admin, audit S7). A square for several, a circle for one.
    mark: 'grid size-[1.125rem] shrink-0 place-items-center rounded-[0.25rem] border border-field-border text-accent-foreground transition-colors group-aria-selected/option:border-accent group-aria-selected/option:bg-accent motion-reduce:transition-none',
    // Hidden by opacity, never by colour: forced colours repaint every colour, and each box would
    // look chosen. The dot is a border for the same reason: a background is dropped there.
    tick: 'size-3.5 opacity-0 group-aria-selected/option:opacity-100',
    dot: 'size-0 rounded-full border-4 border-current opacity-0 group-aria-selected/option:opacity-100',
    // A range reads as one field: two boxes side by side under the group's name.
    // The ends' own labels sit under the heading, quieter than it; an input's intrinsic width would
    // push the unit out of its box in a 9rem column.
    range:
      'grid grid-cols-2 gap-2 px-2 [&_.label]:text-xs [&_.label]:font-normal [&_.label]:text-muted [&_input]:min-w-0',
    footer: 'mt-3 flex justify-end border-t border-border pt-3',
    // One line that scrolls sideways, under the toolbar's row: never a second ragged pile of chips.
    chips:
      'order-last flex basis-full items-center gap-2 overflow-x-auto py-1.5 [scrollbar-width:thin]',
    chip: 'inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-accent-soft ps-3 pe-1 text-sm text-accent-soft-foreground',
    remove: 'size-6 min-w-6 text-current',
  },
  variants: {
    isActive: {
      true: {
        trigger:
          '[--button-bg:var(--accent-soft)] [--button-bg-hover:color-mix(in_oklab,var(--accent)_22%,transparent)] text-accent-soft-foreground',
      },
    },
    isSingle: { true: { mark: 'rounded-full' } },
    isNarrow: {
      // Columns side by side on a desktop; stacked, with a finger's target, in the phone's sheet.
      true: { item: 'min-h-11' },
      false: {
        groups: 'flex-row flex-wrap gap-x-6 gap-y-4',
        group: 'w-52',
        list: 'max-h-64 overflow-y-auto overscroll-contain',
      },
    },
    // Two dates or two amounts need more room than a list of words.
    isRange: { true: {} },
  },
  compoundVariants: [
    { isNarrow: false, isRange: true, className: { group: 'w-72' } },
  ],
});

function optionsOf(group: FilterGroup): readonly FilterOption[] {
  if (group.type === 'dateRange' || group.type === 'amountRange') return [];
  return group.sections
    ? group.sections.flatMap((section) => section.options)
    : (group.options ?? []);
}

const dayFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const dayInYear = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  day: 'numeric',
  month: 'long',
});
// Noon, so no time zone moves the day.
const day = (iso: string) => new Date(`${iso}T12:00:00`);

// A range as a person reads it on a chip: «۱ دی تا ۱۵ دی ۱۴۰۵», «از ۱۰۰٬۰۰۰ تومان».
function rangeText(group: FilterGroup, value: string): string {
  const range = readRange(value);
  if (!range) return value;
  const { from, to } = range;
  // The value may come from an address anyone can type: an end that is not a figure or a real day is
  // shown as it is, never formatted (a bad date throws, and would take the list down with it).
  const isValid = (end: string) =>
    !end ||
    (group.type === 'amountRange' ? Number.isFinite(Number(end)) : isDay(end));
  if (!isValid(from) || !isValid(to)) return value;
  if (group.type === 'amountRange') {
    if (from && to)
      return t.toolbar.rangeBetween(
        formatNumber(Number(from)),
        formatAmount(Number(to), group.unit),
      );
    return from
      ? t.toolbar.rangeAtLeast(formatAmount(Number(from), group.unit))
      : t.toolbar.rangeAtMost(formatAmount(Number(to), group.unit));
  }
  if (from && to) {
    const sameYear =
      dayFormat.formatToParts(day(from)).find((part) => part.type === 'year')
        ?.value ===
      dayFormat.formatToParts(day(to)).find((part) => part.type === 'year')
        ?.value;
    return t.toolbar.rangeBetween(
      (sameYear ? dayInYear : dayFormat).format(day(from)),
      dayFormat.format(day(to)),
    );
  }
  return from
    ? t.toolbar.rangeAtLeast(dayFormat.format(day(from)))
    : t.toolbar.rangeAtMost(dayFormat.format(day(to)));
}

function OptionsList({
  group,
  isNarrow,
}: {
  group: FilterOptionsGroup;
  isNarrow: boolean;
}) {
  const headingId = useId();
  const isSingle = group.selectionMode === 'single';
  const slots = filters({ isNarrow, isSingle });
  const select = (keys: Selection) =>
    group.onChange(
      keys === 'all'
        ? optionsOf(group).map((option) => option.id)
        : [...keys].map(String),
    );
  const item = (option: FilterOption) => (
    <ListBox.Item
      key={option.id}
      id={option.id}
      textValue={option.label}
      className={slots.item()}
    >
      <span aria-hidden data-slot="filter-mark" className={slots.mark()}>
        {isSingle ? (
          <span className={slots.dot()} />
        ) : (
          <TickIcon className={slots.tick()} />
        )}
      </span>
      <Label>{option.label}</Label>
    </ListBox.Item>
  );
  return (
    <div className={slots.group()}>
      <h3 id={headingId} className={slots.groupLabel()}>
        {group.label}
      </h3>
      <ListBox
        aria-labelledby={headingId}
        selectionMode={group.selectionMode ?? 'multiple'}
        // Escape closes the panel; React Aria's default would clear what was just chosen
        escapeKeyBehavior="none"
        selectedKeys={group.value}
        onSelectionChange={select}
        className={slots.list()}
      >
        {group.sections
          ? group.sections.map((section) => (
              <ListBox.Section key={section.id} id={section.id}>
                <Header>{section.label}</Header>
                {section.options.map(item)}
              </ListBox.Section>
            ))
          : (group.options ?? []).map(item)}
      </ListBox>
    </div>
  );
}

function DateRangeGroup({
  group,
  isNarrow,
}: {
  group: FilterDateRangeGroup;
  isNarrow: boolean;
}) {
  const { isDisabled } = useToolbar();
  const slots = filters({ isNarrow, isRange: true });
  const range = readRange(group.value[0]);
  return (
    <div className={slots.group()}>
      <DateRangeField
        label={group.label}
        className={slots.dateGroup()}
        isDisabled={isDisabled}
        presets={group.presets}
        presetsLabel={group.label}
        value={{ start: range?.from ?? '', end: range?.to ?? '' }}
        onChange={(next) => group.onChange(rangeValue(next.start, next.end))}
      />
    </div>
  );
}

type Draft = { from?: number; to?: number };

const draftOf = (value: string | undefined): Draft => {
  const range = readRange(value);
  return {
    from: range?.from ? Number(range.from) : undefined,
    to: range?.to ? Number(range.to) : undefined,
  };
};

// Typing writes the list (and the address, a history entry each) only after a pause or on leaving the
// box, never once per digit. Two ends the wrong way round are put in order.
const SETTLE_MS = 600;

function AmountRangeGroup({
  group,
  isNarrow,
}: {
  group: FilterAmountRangeGroup;
  isNarrow: boolean;
}) {
  const { isDisabled } = useToolbar();
  const headingId = useId();
  const slots = filters({ isNarrow, isRange: true });
  const current = group.value[0] ?? '';
  const [draft, setDraft] = useState(() => draftOf(current));
  // A chip removed or «پاک کردن همه» changes the value from outside: the boxes follow it.
  const [seen, setSeen] = useState(current);
  if (seen !== current) {
    setSeen(current);
    setDraft(draftOf(current));
  }
  const pending = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const write = useRef((_: Draft) => {});
  useLayoutEffect(() => {
    write.current = ({ from, to }: Draft) => {
      const [low, high] =
        from !== undefined && to !== undefined && from > to
          ? [to, from]
          : [from, to];
      const next = rangeValue(
        low === undefined ? '' : String(low),
        high === undefined ? '' : String(high),
      );
      if ((next[0] ?? '') !== current) group.onChange(next);
    };
  });
  const flush = () => {
    clearTimeout(timer.current);
    if (pending.current) write.current(pending.current);
    pending.current = null;
  };
  // The panel closed while a figure waited: it is written all the same.
  useEffect(() => flush, []);
  const change = (next: Draft) => {
    setDraft(next);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SETTLE_MS);
  };
  return (
    <div role="group" aria-labelledby={headingId} className={slots.group()}>
      <h3 id={headingId} className={slots.groupLabel()}>
        {group.label}
      </h3>
      <div className={slots.range()}>
        <AmountField
          label={t.toolbar.rangeFrom}
          unit={group.unit}
          minValue={0}
          isDisabled={isDisabled}
          value={draft.from}
          onChange={(from) => change({ ...draft, from })}
          onBlur={flush}
        />
        <AmountField
          label={t.toolbar.rangeTo}
          unit={group.unit}
          minValue={0}
          isDisabled={isDisabled}
          value={draft.to}
          onChange={(to) => change({ ...draft, to })}
          onBlur={flush}
        />
      </div>
    </div>
  );
}

function GroupView({
  group,
  isNarrow,
}: {
  group: FilterGroup;
  isNarrow: boolean;
}) {
  if (group.type === 'dateRange')
    return <DateRangeGroup group={group} isNarrow={isNarrow} />;
  if (group.type === 'amountRange')
    return <AmountRangeGroup group={group} isNarrow={isNarrow} />;
  return <OptionsList group={group} isNarrow={isNarrow} />;
}

// The chosen values under the toolbar's row, each removable, with «پاک کردن همه» at the end.
function ChosenChips({
  groups,
  onClear,
  trigger,
}: {
  groups: readonly FilterGroup[];
  onClear: () => void;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const { isDisabled } = useToolbar();
  const slots = filters();
  const removers = useRef(new Map<string, HTMLButtonElement>());
  const chosen = groups.flatMap((group) =>
    group.value.map((id) => ({
      group,
      id,
      key: `${group.id}:${id}`,
      name: t.toolbar.chosenValue(
        group.label,
        group.type === 'dateRange' || group.type === 'amountRange'
          ? rangeText(group, id)
          : (optionsOf(group).find((option) => option.id === id)?.label ?? id),
      ),
    })),
  );
  if (!chosen.length) return null;
  // A removed chip takes its focused button with it: focus goes first to the chip that takes its place.
  const remove = (index: number) => {
    const { group, id } = chosen[index]!;
    const next = chosen[index + 1] ?? chosen[index - 1];
    (next ? removers.current.get(next.key) : trigger.current)?.focus();
    group.onChange(group.value.filter((value) => value !== id));
  };
  return (
    <div
      role="group"
      aria-label={t.toolbar.chosenFilters}
      className={slots.chips()}
    >
      {chosen.map(({ key, name }, index) => (
        <span key={key} className={slots.chip()}>
          {name}
          <Button
            ref={(node: HTMLButtonElement | null) => {
              if (node) removers.current.set(key, node);
              else removers.current.delete(key);
            }}
            isIconOnly
            size="sm"
            variant="ghost"
            aria-label={t.toolbar.removeFilter(name)}
            isDisabled={isDisabled}
            className={slots.remove()}
            onPress={() => remove(index)}
          >
            <CloseIcon />
          </Button>
        </span>
      ))}
      <Button
        size="sm"
        variant="ghost"
        isDisabled={isDisabled}
        className="shrink-0"
        onPress={() => {
          trigger.current?.focus();
          onClear();
        }}
      >
        {t.toolbar.clearAll}
      </Button>
    </div>
  );
}

/**
 * One entry point for every filter of a list: a button with the count of chosen values that opens the
 * groups as columns (a bottom sheet on a phone). A choice applies at once.
 */
export function Filters({
  label = t.toolbar.filters,
  groups,
  onClearAll,
  resultCount,
}: FiltersProps) {
  const { isDisabled } = useToolbar();
  const isNarrow = useIsNarrow('sm');
  const [isOpen, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The sheet and the popover are two overlays: crossing the breakpoint closes whichever was open.
  const [wasNarrow, setWasNarrow] = useState(isNarrow);
  if (wasNarrow !== isNarrow) {
    setWasNarrow(isNarrow);
    setOpen(false);
  }
  const count = groups.reduce((sum, group) => sum + group.value.length, 0);
  const slots = filters({ isActive: count > 0, isNarrow });
  const clearAll =
    onClearAll ??
    (() => {
      for (const group of groups) if (group.value.length) group.onChange([]);
    });
  const listed = groups.filter((group) => !group.isExternal);
  const trigger = (
    <Button
      ref={triggerRef}
      variant="secondary"
      isDisabled={isDisabled}
      className={slots.trigger()}
      aria-label={
        count ? t.toolbar.filtersChosen(label, formatNumber(count)) : label
      }
      onPress={isNarrow ? () => setOpen(true) : undefined}
    >
      <FilterIcon />
      <span className={slots.word()}>{label}</span>
      {count ? (
        <span aria-hidden className={slots.badge()}>
          {formatNumber(count)}
        </span>
      ) : null}
    </Button>
  );
  const lists = (
    <div className={slots.groups()}>
      {listed.map((group) => (
        <GroupView key={group.id} group={group} isNarrow={isNarrow} />
      ))}
    </div>
  );
  return (
    <>
      {isNarrow ? (
        <>
          {trigger}
          <BottomSheet
            isOpen={isOpen}
            onOpenChange={setOpen}
            title={label}
            footer={
              <>
                <Button
                  size="lg"
                  variant="secondary"
                  isDisabled={count === 0}
                  onPress={clearAll}
                >
                  {t.toolbar.clearAll}
                </Button>
                <Button size="lg" onPress={() => setOpen(false)}>
                  {resultCount === undefined
                    ? t.common.close
                    : resultCount === 0
                      ? t.toolbar.noResults
                      : t.toolbar.showResults(formatNumber(resultCount))}
                </Button>
              </>
            }
          >
            {lists}
          </BottomSheet>
        </>
      ) : (
        <Popover>
          {trigger}
          <Popover.Content placement="bottom start" className={slots.popover()}>
            <Popover.Dialog>
              <Popover.Heading className={slots.heading()}>
                {label}
              </Popover.Heading>
              <div className="mt-3">{lists}</div>
              <div className={slots.footer()}>
                <Button
                  size="sm"
                  variant="ghost"
                  isDisabled={count === 0}
                  onPress={clearAll}
                >
                  {t.toolbar.clearAll}
                </Button>
              </div>
            </Popover.Dialog>
          </Popover.Content>
        </Popover>
      )}
      <ChosenChips groups={groups} onClear={clearAll} trigger={triggerRef} />
    </>
  );
}
