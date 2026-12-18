'use client';

import {
  Avatar,
  ComboBox,
  Description,
  Input,
  Label,
  ListBox,
} from '@heroui/react';
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { tv } from 'tailwind-variants';
import { Spinner } from '../primitives';
import { OpenLayer } from '../providers/OpenLayer';
import { formatNumber, t } from '../strings';
import { toLatinDigits } from '../strings/digits';

const searchPicker = tv({
  slots: {
    root: 'flex w-full flex-col',
    box: 'relative',
    input: 'w-full pe-10',
    spinner: 'pointer-events-none absolute inset-y-0 end-3 my-auto',
    item: 'flex items-center gap-3 py-2',
    text: 'flex min-w-0 flex-1 flex-col',
    label: 'truncate font-medium',
    description: 'truncate text-sm text-muted',
    state: 'flex items-center gap-2 p-3 text-sm text-muted',
  },
});

export type SearchPickerRow = {
  id: string;
  /** What the row is called, and what a screen reader and the typed-ahead match read. */
  label: string;
  /** A second line: a handle, an id, a phone number (wrap a Latin one in LtrText). */
  description?: ReactNode;
  /** A person's photo at the start of the row; `''` draws their initial alone. */
  image?: string;
  isDisabled?: boolean;
};

type SearchPickerProps<Row extends SearchPickerRow> = {
  /** What is being picked («کاربر»): the box's visible name. */
  label: string;
  /** Asks the server: called a moment after typing stops, with a signal that aborts a stale request. */
  search?: (query: string, signal: AbortSignal) => Promise<readonly Row[]>;
  /** Or every row up front: the part searches the label and a string second line itself. */
  items?: readonly Row[];
  /** A row was picked with a press or Enter; the box empties for the next search. */
  onPick: (row: Row) => void;
  /** Rows to leave out (already chosen ones). */
  exclude?: readonly string[];
  /** Typed characters before a search: 2 with `search`, 1 with `items`. */
  minLength?: number;
  /** Defaults to «نام، شناسه یا شماره را بنویسید». */
  placeholder?: string;
  description?: string;
  /** Said when nothing matches; defaults to «نتیجه‌ای پیدا نشد.». */
  emptyText?: string;
  isDisabled?: boolean;
  className?: string;
};

type Phase = 'idle' | 'loading' | 'done' | 'failed';

// The waiting time after the last key before the server is asked: short enough to feel live, long enough
// that a name typed at speed is one request.
const DEBOUNCE_MS = 250;

// The same word typed on a Persian, an Arabic or a Latin keyboard: ي and ك, Persian digits, half-spaces.
function normalize(text: string): string {
  return toLatinDigits(text)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/‌/g, ' ')
    .toLowerCase()
    .trim();
}

// A search box whose matches drop below it as a listbox (React Aria's combo box: its keyboard, its
// announcements). The screen hands in an async search or the rows; a press or Enter picks one.
export function SearchPicker<Row extends SearchPickerRow>({
  label,
  search,
  items,
  onPick,
  exclude,
  minLength = search ? 2 : 1,
  placeholder = t.searchPicker.placeholder,
  description,
  emptyText = t.searchPicker.noResults,
  isDisabled,
  className,
}: SearchPickerProps<Row>) {
  const [query, setQuery] = useState('');
  // Rows keep the query they answer: until the next query's answer arrives, the list offers nothing to
  // pick rather than the last query's rows.
  const [found, setFound] = useState<{ query: string; rows: readonly Row[] }>({
    query: '',
    rows: [],
  });
  const [phase, setPhase] = useState<Phase>('idle');
  const slots = searchPicker();
  const typed = normalize(query);
  const isShort = typed.length < minLength;

  const ask = useEffectEvent((text: string, signal: AbortSignal) =>
    search ? search(text, signal) : Promise.resolve([]),
  );
  useEffect(() => {
    if (!search || isShort) {
      setPhase('idle');
      return;
    }
    setPhase('loading');
    const controller = new AbortController();
    const timer = setTimeout(() => {
      ask(typed, controller.signal).then(
        (rows) => {
          if (controller.signal.aborted) return;
          setFound({ query: typed, rows });
          setPhase('done');
        },
        () => {
          if (controller.signal.aborted) return;
          // the last query's rows would answer a question nobody asked; the list says it failed instead
          setFound({ query: typed, rows: [] });
          setPhase('failed');
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [typed, isShort, search !== undefined]);

  const candidates = isShort
    ? []
    : search
      ? found.query === typed
        ? found.rows
        : []
      : (items ?? []).filter((row) =>
          normalize(
            `${row.label} ${typeof row.description === 'string' ? row.description : ''}`,
          ).includes(typed),
        );
  const rows = exclude?.length
    ? candidates.filter((row) => !exclude.includes(row.id))
    : candidates;

  const stateText = isShort
    ? t.searchPicker.tooShort(formatNumber(minLength))
    : phase === 'loading'
      ? t.searchPicker.searching
      : phase === 'failed'
        ? t.searchPicker.failed
        : emptyText;

  return (
    <ComboBox
      fullWidth
      className={slots.root({ className })}
      menuTrigger="input"
      allowsEmptyCollection
      isDisabled={isDisabled}
      items={rows}
      inputValue={query}
      onInputChange={setQuery}
      // It never holds a choice: a pick is handed over and the box is ready for the next search.
      selectedKey={null}
      onSelectionChange={(key) => {
        const row = rows.find((item) => item.id === key);
        if (!row) return;
        onPick(row);
        setQuery('');
      }}
      disabledKeys={rows.filter((row) => row.isDisabled).map((row) => row.id)}
    >
      <Label>{label}</Label>
      {/* Not HeroUI's InputGroup: it takes its last child for the arrow button, so a spinner there would
          take the input's place. A search needs no arrow; the spinner sits over the box's end instead. */}
      <div
        className={slots.box()}
        // Enter that confirms an input method's word is not a pick (web.dev, IME-safe Enter): React Aria
        // reads every Enter, so this one stops before it gets there.
        onKeyDownCapture={(event) => {
          if (
            event.key === 'Enter' &&
            (event.nativeEvent.isComposing || event.keyCode === 229)
          )
            event.stopPropagation();
        }}
      >
        <Input placeholder={placeholder} className={slots.input()} />
        <Spinner
          size="sm"
          aria-hidden
          className={slots.spinner({
            class: phase === 'loading' && !isShort ? undefined : 'invisible',
          })}
        />
      </div>
      {description ? <Description>{description}</Description> : null}
      <ComboBox.Popover>
        <OpenLayer />
        <ListBox
          renderEmptyState={() => (
            <p className={slots.state()}>
              {phase === 'loading' && !isShort ? (
                <Spinner size="sm" aria-hidden />
              ) : null}
              {stateText}
            </p>
          )}
        >
          {(row: Row) => (
            <ListBox.Item id={row.id} textValue={row.label}>
              <span className={slots.item()}>
                {row.image !== undefined ? (
                  <Avatar size="sm" aria-hidden className="shrink-0">
                    {row.image ? <Avatar.Image src={row.image} alt="" /> : null}
                    <Avatar.Fallback>{row.label.slice(0, 1)}</Avatar.Fallback>
                  </Avatar>
                ) : null}
                <span className={slots.text()}>
                  <Label className={slots.label()}>{row.label}</Label>
                  {row.description ? (
                    <Description className={slots.description()}>
                      {row.description}
                    </Description>
                  ) : null}
                </span>
              </span>
            </ListBox.Item>
          )}
        </ListBox>
      </ComboBox.Popover>
    </ComboBox>
  );
}
