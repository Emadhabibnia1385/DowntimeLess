'use client';

import {
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { tv } from 'tailwind-variants';
import { ServerErrorsContext } from '../forms/binding';
import { useSubmitting } from '../forms/submitting';
import { useLeaveGuard } from './leaveGuard';
import { SaveBar } from './saveBar';

const formPage = tv({
  slots: {
    // A container: the sections lay their heading beside the fields when the page, not the screen,
    // is wide enough, so the same form reads right beside an aside or in a narrow column.
    root: '@container flex min-w-0 flex-col outline-none',
    layout: 'flex min-w-0 flex-col gap-8',
    main: 'flex min-w-0 flex-col gap-8',
    aside: 'min-w-0',
    section:
      'grid min-w-0 gap-4 border-separator not-first:border-t not-first:pt-8 @3xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] @3xl:gap-10',
    heading: 'min-w-0',
    title: 'text-base font-semibold text-foreground',
    description: 'mt-1 text-sm text-muted text-pretty',
    fields:
      'flex min-w-0 flex-col gap-5 rounded-2xl border border-border bg-surface p-4 shadow-surface sm:p-5',
  },
  variants: {
    // With an aside the page is two columns from 1280px; the aside holds still beside the fields.
    hasAside: {
      true: {
        layout: 'xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start',
        aside: 'xl:sticky xl:top-(--nasim-main-pad-top,1.5rem)',
      },
    },
  },
});

/** What FormPage reads of a React Hook Form form (`useForm`'s return fits); typed by shape. */
type FormLike = {
  formState: {
    isDirty: boolean;
    dirtyFields: object;
    isSubmitSuccessful: boolean;
  };
  reset: (values?: never) => void;
  getValues: () => unknown;
  setValue: (
    name: never,
    value: never,
    options: { shouldDirty: boolean },
  ) => void;
  // The form's start: one object until a `reset(values)` puts another in its place. There is no public
  // way to tell a reset from values that only equal the start again.
  control: { _defaultValues: unknown };
};

type FormPageProps = {
  /** The sections, `FormPage.Section` each. */
  children: ReactNode;
  /**
   * The form of a `FormRoot` around the page (`useForm`'s return): what changed, discard and the new
   * starting point after a save come from it. Without it (an `ActionForm`), the page compares what
   * the form would post with what it posted last.
   */
  form?: FormLike;
  /** What the server said about the last save, shown in the bar; a save with an error keeps the bar. */
  error?: ReactNode;
  /** A summary beside the form from 1280px (what will happen), under it on a phone. */
  aside?: ReactNode;
  /** Names the save button; defaults to «ذخیرهٔ تغییرات». */
  saveLabel?: string;
  /** Names the discard button; defaults to «دور ریختن». */
  discardLabel?: string;
  className?: string;
};

// What a native form would post, as one comparable string per field name.
function snapshot(form: HTMLFormElement | null): Map<string, string> {
  const fields = new Map<string, string>();
  if (!form) return fields;
  for (const [name, value] of new FormData(form)) {
    const text =
      typeof value === 'string' ? value : `${value.name}:${value.size}`;
    fields.set(name, fields.has(name) ? `${fields.get(name)}\n${text}` : text);
  }
  return fields;
}

function differences(a: Map<string, string>, b: Map<string, string>): number {
  let count = 0;
  for (const name of new Set([...a.keys(), ...b.keys()]))
    if (a.get(name) !== b.get(name)) count += 1;
  return count;
}

// As React Hook Form copies its values: plain objects and arrays by value, every other instance (a date
// object, a File) by reference, so a field gets back the kind of value it gave.
const copy = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(copy)
    : value !== null &&
        typeof value === 'object' &&
        Object.getPrototypeOf(value) === Object.prototype
      ? Object.fromEntries(
          Object.entries(value).map(([key, one]) => [key, copy(one)]),
        )
      : value;

// React Hook Form's dirtyFields is a tree of trues: the changed values are its leaves.
function leaves(tree: unknown): number {
  if (tree === true) return 1;
  if (!tree || typeof tree !== 'object') return 0;
  return Object.values(tree).reduce<number>(
    (sum, branch) => sum + leaves(branch),
    0,
  );
}

/**
 * A long form as titled sections, with one save bar at the bottom of the screen that appears when
 * something changed. Put it inside a `FormRoot` (and pass its `form`) or an `ActionForm`; the bar's
 * save submits that form. Leaving the page with changes asks first.
 */
export function FormPage({
  children,
  form,
  error,
  aside,
  saveLabel,
  discardLabel,
  className,
}: FormPageProps) {
  const element = useRef<HTMLDivElement>(null);
  const pending = useSubmitting();
  const { answer } = use(ServerErrorsContext);
  // A new generation remounts the fields of an ActionForm, which keep their own state from defaultValue.
  const [generation, setGeneration] = useState(0);
  const baseline = useRef<Map<string, string>>(new Map());
  const [native, setNative] = useState(0);
  const slots = formPage({ hasAside: aside !== undefined });

  // Read while rendering: that is how React Hook Form knows to re-render for them.
  const isDirty = form ? form.formState.isDirty : native > 0;
  const changes = form ? leaves(form.formState.dirtyFields) : native;
  const succeeded = form ? form.formState.isSubmitSuccessful : true;

  const owner = () => element.current?.closest('form') ?? null;
  const measure = useCallback(() => {
    if (form) return;
    setNative(differences(baseline.current, snapshot(owner())));
  }, [form]);
  // After the event: React has committed the value it set, and a select's hidden input holds it.
  const check = () => {
    if (!form) setTimeout(measure, 0);
  };

  useLayoutEffect(() => {
    if (form) return;
    baseline.current = snapshot(owner());
    setNative(0);
  }, [form, generation]);

  // A save that went through makes what was saved the new starting point; one that failed (it threw,
  // or the server answered with errors) keeps the bar and the changes.
  // The start is what was sent, not what the fields hold when the answer comes: an edit typed while
  // the save ran is still a change.
  const sent = useRef<{ values: unknown; start?: unknown } | null>(null);
  // A discard puts the failed save's error away with the changes it was about, until the next save.
  const [hidesError, setHidesError] = useState(false);
  useEffect(() => {
    if (pending) {
      setHidesError(false);
      sent.current ??= {
        values: form
          ? copy(form.getValues())
          : snapshot(element.current?.closest('form') ?? null),
        // React Hook Form keeps one object for its start until a `reset(values)` replaces it.
        start: form?.control._defaultValues,
      };
      return;
    }
    const last = sent.current;
    if (!last) return;
    sent.current = null;
    if (!succeeded || error || answer) return;
    if (form) {
      // The screen reset the form itself (to what the server answered), and that stands. Told by the
      // start being a new object, not by the form being clean: a field typed back to its old value
      // while the save ran is clean too, and is a change against what was saved.
      if (form.control._defaultValues !== last.start) return;
      const now = form.getValues() as Record<string, unknown>;
      const before = last.values as Record<string, unknown>;
      form.reset(before as never);
      // reset clears the dirty marks; the fields typed meanwhile get theirs back
      for (const [name, value] of Object.entries(now))
        if (JSON.stringify(value) !== JSON.stringify(before[name]))
          form.setValue(name as never, value as never, { shouldDirty: true });
    } else {
      baseline.current = last.values as Map<string, string>;
      measure();
    }
  }, [pending, succeeded, error, answer, form, measure]);

  const discard = () => {
    setHidesError(true);
    if (form) form.reset();
    else setGeneration((value) => value + 1);
  };

  const guard = useLeaveGuard(isDirty);

  return (
    <div
      ref={element}
      tabIndex={-1}
      data-bar-owner=""
      className={slots.root({ className })}
      onInput={check}
      onChange={check}
      onClick={check}
      onKeyUp={check}
    >
      <div className={slots.layout()}>
        <div key={generation} className={slots.main()}>
          {children}
        </div>
        {aside !== undefined ? (
          <aside className={slots.aside()}>{aside}</aside>
        ) : null}
      </div>
      <SaveBar
        // the error rides on the changes it is about: a discard takes both away
        isOpen={isDirty || pending}
        changes={changes || undefined}
        error={hidesError ? undefined : error}
        isPending={pending}
        onDiscard={discard}
        confirmDiscard
        saveLabel={saveLabel}
        discardLabel={discardLabel}
      />
      {guard}
    </div>
  );
}

/** The props of `FormPage.Section`. */
export type FormPageSectionProps = {
  title: ReactNode;
  /** What the section is for, in a line or two: beside its fields on a wide page, above on a phone. */
  description?: ReactNode;
  /** The fields. */
  children: ReactNode;
};

function FormSection({ title, description, children }: FormPageSectionProps) {
  const id = useId();
  const slots = formPage();
  return (
    <section aria-labelledby={id} className={slots.section()}>
      <div className={slots.heading()}>
        <h2 id={id} className={slots.title()}>
          {title}
        </h2>
        {description ? (
          <p className={slots.description()}>{description}</p>
        ) : null}
      </div>
      <div className={slots.fields()}>{children}</div>
    </section>
  );
}

FormPage.Section = FormSection;
