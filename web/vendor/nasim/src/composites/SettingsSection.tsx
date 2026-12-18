'use client';

import { Form } from '@heroui/react';
import {
  createContext,
  type FormEvent,
  type ReactNode,
  use,
  useId,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { tv } from 'tailwind-variants';
import { type BoundField, FormBindingContext } from '../forms/binding';
import { t } from '../strings';
import { useLeaveGuard } from './leaveGuard';
import { SaveBar } from './saveBar';

const settingsSection = tv({
  slots: {
    // the heading sits above its card, so sections in a column read as one page, not a pile of cards
    root: 'min-w-0 outline-none',
    head: 'mb-3 px-1',
    card: 'rounded-2xl border border-border bg-surface shadow-surface',
    title: 'text-base font-semibold text-foreground',
    description: 'mt-1 text-sm text-muted text-pretty',
    // nasim-setting-rows: tokens.css lays a field put here as a row, its box at the row's end.
    // the hairlines between rows are in tokens.css: a field's hidden input is a row's sibling
    rows: 'nasim-setting-rows flex flex-col px-4 sm:px-5 *:py-4',
    bar: 'mx-2 mb-2',
  },
});

const same = (a: unknown, b: unknown) =>
  Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);

// The section's typed values: what each named field started from (its defaultValue), what was saved
// over it, and what was typed since. A store, so a keystroke re-renders the field and the bar only.
function createDraft() {
  const defaults = new Map<string, unknown>();
  const saved = new Map<string, { value: unknown; over: unknown }>();
  const draft = new Map<string, unknown>();
  const listeners = new Set<() => void>();
  // A field whose effect re-runs (a new defaultValue) unregisters and registers in one commit: its
  // typing survives, because the forgetting waits for a microtask that a register cancels.
  const leaving = new Set<string>();
  let version = 0;
  const emit = () => {
    version += 1;
    for (const listener of listeners) listener();
  };
  // What the field holds when nothing is typed: the value saved last, until the screen's own value
  // (the refetched one) replaces the one it was saved over.
  const base = (name: string) => {
    const last = saved.get(name);
    return last && same(last.over, defaults.get(name))
      ? last.value
      : defaults.get(name);
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,
    register(name: string, value: unknown) {
      leaving.delete(name);
      defaults.set(name, value);
      if (draft.has(name) && same(draft.get(name), base(name)))
        draft.delete(name);
      emit();
    },
    // A field that left the screen is no longer a change, and is not saved.
    unregister(name: string) {
      leaving.add(name);
      queueMicrotask(() => {
        if (!leaving.delete(name)) return;
        defaults.delete(name);
        draft.delete(name);
        saved.delete(name);
        emit();
      });
    },
    shown: (name: string, fallback: unknown) =>
      draft.has(name)
        ? draft.get(name)
        : defaults.has(name)
          ? base(name)
          : fallback,
    set(name: string, value: unknown) {
      if (same(value, base(name))) draft.delete(name);
      else draft.set(name, value);
      emit();
    },
    changes: () => draft.size,
    values() {
      const all: Record<string, unknown> = {};
      for (const name of defaults.keys())
        all[name] = draft.has(name) ? draft.get(name) : base(name);
      return all;
    },
    commit(values: Record<string, unknown>) {
      for (const [name, value] of Object.entries(values))
        saved.set(name, { value, over: defaults.get(name) });
      // what was typed while the save ran was not sent: it stays a change
      for (const [name, value] of Object.entries(values))
        if (draft.has(name) && same(draft.get(name), value)) draft.delete(name);
      emit();
    },
    discard() {
      draft.clear();
      emit();
    },
  };
}

type Draft = ReturnType<typeof createDraft>;

const DraftStore = createContext<Draft | null>(null);

// A field named inside a section reads and writes the section's draft; its defaultValue is the saved
// value the screen has.
const DraftField: BoundField = function DraftField({
  name,
  defaultValue,
  children,
}) {
  const store = use(DraftStore);
  if (!store) throw new Error('DraftField outside a SettingsSection');
  useSyncExternalStore(store.subscribe, store.version, store.version);
  const key = JSON.stringify(defaultValue ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the key stands for defaultValue: an array passed anew each render is the same value
  useLayoutEffect(() => {
    store.register(name, defaultValue);
    return () => store.unregister(name);
  }, [store, name, key]);
  return children({
    value: store.shown(name, defaultValue) as typeof defaultValue,
    onChange: (value) => store.set(name, value),
    onBlur: () => {},
    isInvalid: false,
    errorMessage: undefined,
    name,
  });
};

const BINDING = { Field: DraftField, validationBehavior: 'aria' } as const;

type SettingsSectionProps = {
  title: ReactNode;
  /** What the section holds, in a line. */
  description?: ReactNode;
  /**
   * The rows: `SettingSwitch`, `SettingSelect`, `SettingLink`, `SettingRow`, and fields bound by
   * `name` (TextField, NumberField, AmountField…) with the saved value as `defaultValue`.
   */
  children: ReactNode;
  /**
   * Saves the section's typed values, every named field by its name. With it a bar appears at the
   * section's foot after a change, with discard and save. A rejection keeps the bar: a string it
   * rejects with is shown as the reason, anything else as «ذخیره نشد».
   */
  onSave?: (values: Record<string, unknown>) => unknown;
  /** Names the save button; defaults to «ذخیرهٔ تغییرات». */
  saveLabel?: string;
  /** Gives the heading an id (a link to the section); it is named by it either way. */
  id?: string;
  className?: string;
};

/**
 * A titled card of settings rows. A choice (a switch, a select) saves itself the moment it is made;
 * what is typed is saved together, from the bar that appears at the section's foot after a change.
 */
export function SettingsSection({
  title,
  description,
  children,
  onSave,
  saveLabel,
  id,
  className,
}: SettingsSectionProps) {
  const generated = useId();
  const headingId = id ?? generated;
  const slots = settingsSection();
  const [store] = useState(createDraft);
  useSyncExternalStore(store.subscribe, store.version, store.version);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changes = store.changes();
  const guard = useLeaveGuard(changes > 0);

  const head = (
    <div className={slots.head()}>
      <h2 id={headingId} className={slots.title()}>
        {title}
      </h2>
      {description ? (
        <p className={slots.description()}>{description}</p>
      ) : null}
    </div>
  );
  const rows = <div className={slots.rows()}>{children}</div>;

  if (!onSave)
    return (
      <section
        aria-labelledby={headingId}
        className={slots.root({ className })}
      >
        {head}
        <div className={slots.card()}>{rows}</div>
      </section>
    );

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || changes === 0) return;
    const values = store.values();
    setPending(true);
    setError(null);
    try {
      await onSave(values);
      store.commit(values);
    } catch (reason) {
      setError(typeof reason === 'string' ? reason : t.saveBar.failed);
    } finally {
      setPending(false);
    }
  };

  return (
    <section
      aria-labelledby={headingId}
      tabIndex={-1}
      data-bar-owner=""
      className={slots.root({ className })}
    >
      {head}
      <DraftStore value={store}>
        <FormBindingContext value={BINDING}>
          <Form
            validationBehavior="aria"
            aria-labelledby={headingId}
            onSubmit={save}
            className={slots.card()}
          >
            {rows}
            <div className={slots.bar()}>
              <SaveBar
                isOpen={changes > 0 || pending}
                changes={changes}
                error={error}
                isPending={pending}
                onDiscard={() => {
                  setError(null);
                  store.discard();
                }}
                saveLabel={saveLabel}
              />
            </div>
          </Form>
        </FormBindingContext>
      </DraftStore>
      {guard}
    </section>
  );
}
