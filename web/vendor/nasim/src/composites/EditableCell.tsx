'use client';

import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react';
import { tv } from 'tailwind-variants';
import { PencilIcon } from '../icons';
import { Spinner } from '../primitives';
import { t } from '../strings';

/** What `EditableCell` hands its field: spread it on an `AmountField`, a `Select`, a `TextField`. */
export type EditableFieldProps<V> = {
  value: V;
  onChange: (value: V) => void;
  /** The cell's `label`: the field's name for a screen reader (hide its visible label in a table). */
  label: string;
  autoFocus: true;
  isDisabled: boolean;
  isInvalid: boolean;
};

export type EditableCellProps<V> = {
  /** What is edited, with its row («قیمت پلن ۳۰ روزه»): the pencil's name and the field's. */
  label: string;
  /** The stored value; the field starts from it each time it opens. */
  value: V;
  /** The value as the cell shows it when not editing (`formatAmount(price, 'toman')`). */
  children: ReactNode;
  /** The screen's field, given the draft and its state: the cell is the shell, never the field. */
  field: (props: EditableFieldProps<V>) => ReactNode;
  /**
   * Called with a changed value on Enter, or when the focus leaves the field. While its promise runs the
   * field waits, disabled, with a spinner; a rejection keeps the field open with the error under it.
   */
  onSave: (value: V) => void | Promise<void>;
  isDisabled?: boolean;
};

const cell = tv({
  slots: {
    // The value and its pencil as one button: a press anywhere on it opens the field.
    show: 'group/edit -mx-2 inline-flex min-h-8 cursor-text whitespace-nowrap items-center gap-1.5 rounded-lg px-2 text-start outline-none transition-colors hover:bg-default focus-visible:shadow-[0_0_0_2px_var(--focus)] disabled:cursor-default disabled:hover:bg-transparent motion-reduce:transition-none',
    pencil:
      'size-3.5 shrink-0 text-muted opacity-60 group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100',
    // Wide enough for an amount and its unit, never wider than the column wants.
    // The column's width, never an input's own (which pushed the column out): give an editable column a
    // `minWidth` that holds its field («11rem» for an amount and its unit).
    edit: 'relative flex w-full min-w-36 flex-col gap-1 [&_.label]:sr-only [&_input]:w-full [&_input]:min-w-0',
    busy: 'pointer-events-none absolute inset-y-0 end-2 grid place-items-center',
    error: 'text-xs text-danger whitespace-normal',
    hint: 'sr-only',
  },
});

const slots = cell();

// Focus that moved into something the field opened (a select's list, a date picker) has not left it.
// Not `grid`: the table itself is one, and focus moving to another cell has left.
const OPENED = '[role=listbox],[role=dialog],[role=menu]';

/**
 * A cell that becomes a field on a press (or Enter on its pencil), saves on Enter or when the focus
 * leaves with a change, and goes back on Escape. Pending and a failure show on the cell; the keyboard
 * returns to the cell's button afterwards, so the table keeps its place.
 */
export function EditableCell<V>({
  label,
  value,
  children,
  field,
  onSave,
  isDisabled = false,
}: EditableCellProps<V>) {
  const [draft, setDraft] = useState<{ value: V } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const errorId = useId();
  const hintId = useId();
  // Read by a save scheduled after the field's own Enter: state in that closure would be a draw late.
  const latest = useRef<{ value: V } | null>(null);
  latest.current = draft;
  const busy = useRef(false);

  // Enter and Escape give the keyboard back to the cell. After a blur the focus is where the person
  // put it (the next field, another cell): it is taken back only if it fell to the page with the box.
  const close = (refocus: boolean) => {
    setDraft(null);
    setError(false);
    // After React draws the button again.
    requestAnimationFrame(() => {
      const at = document.activeElement;
      if (refocus || !at || at === document.body) button.current?.focus();
    });
  };

  const save = async (refocus: boolean) => {
    const now = latest.current;
    if (!now || busy.current) return;
    if (Object.is(now.value, value)) return close(refocus);
    busy.current = true;
    setPending(true);
    setError(false);
    try {
      await onSave(now.value);
      close(refocus);
    } catch {
      setError(true);
      // The field was disabled while it saved, and the browser dropped its focus to the page: Enter
      // and Escape would go nowhere. It takes the keyboard back once it is enabled again.
      requestAnimationFrame(() => {
        const at = document.activeElement;
        if (!at || at === document.body)
          box.current
            ?.querySelector<HTMLElement>('input,textarea,select,button')
            ?.focus();
      });
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  const keys = (event: KeyboardEvent) => {
    // Keys inside a list the field opened (a select's options) are that list's: React's events come
    // up through its portal.
    if (!box.current?.contains(event.target as Node)) return;
    if (event.key === 'Escape') {
      // The grid's Escape clears its selection: this one only cancels the edit.
      event.stopPropagation();
      if (!busy.current) close(true);
    } else if (
      event.key === 'Enter' &&
      !event.nativeEvent.isComposing &&
      // A select's trigger opens its list on Enter: that is not the save.
      !(event.target as Element).matches(
        '[aria-expanded],[aria-haspopup]:not([aria-haspopup="false"])',
      )
    ) {
      // Caught on the way down, as a number field keeps its Enter to itself; the save waits for the
      // field to commit what was typed.
      event.preventDefault();
      setTimeout(() => void save(true));
    }
  };

  const left = (event: FocusEvent) => {
    const next = event.relatedTarget as Element | null;
    if (next && box.current?.contains(next)) return;
    // Only a popup the field opened, not the side panel or modal the whole table sits in.
    const popup = next?.closest(OPENED);
    if (popup && !popup.contains(box.current)) return;
    // A failed save stays open when the focus leaves: the error is not lost by a stray click.
    if (!error) void save(false);
  };

  if (!draft)
    return (
      <button
        ref={button}
        type="button"
        disabled={isDisabled}
        className={slots.show()}
        onClick={() => setDraft({ value })}
      >
        <span className="sr-only">{t.table.edit(label)}: </span>
        <span>{children}</span>
        <PencilIcon aria-hidden className={slots.pencil()} />
      </button>
    );

  return (
    <div
      ref={box}
      className={slots.edit()}
      onKeyDownCapture={keys}
      onBlur={left}
      aria-busy={pending || undefined}
      aria-describedby={error ? errorId : hintId}
    >
      {field({
        value: draft.value,
        onChange: (next) => {
          setDraft({ value: next });
          setError(false);
        },
        label,
        autoFocus: true,
        isDisabled: pending,
        isInvalid: error,
      })}
      {pending ? (
        <span className={slots.busy()}>
          <Spinner size="sm" />
        </span>
      ) : null}
      {error ? (
        <span id={errorId} role="alert" className={slots.error()}>
          {t.table.saveFailed}
        </span>
      ) : (
        <span id={hintId} className={slots.hint()}>
          {t.table.editHint}
        </span>
      )}
    </div>
  );
}
