'use client';

import { createContext, type ReactNode, type Ref, use, useState } from 'react';

/** What every field shows and accepts, wherever its value lives. */
export type FieldProps = {
  /** The field's visible name, from the screen's strings; it is also its accessible name. */
  label: ReactNode;
  /** A hint under the field, linked to it so a screen reader reads it after the name. */
  description?: ReactNode;
  /**
   * The field must be filled, said to a screen reader. `ActionForm` has the browser check it; in
   * `FormRoot` the Zod schema is what refuses an empty value.
   */
  isRequired?: boolean;
  /** Shown dimmed; it takes no focus and no input. */
  isDisabled?: boolean;
  /** Shown and focusable, but not editable: a value the person may read and copy. */
  isReadOnly?: boolean;
  /** Focus left the field; in a form the form's own blur runs too. */
  onBlur?: () => void;
  /** The element a person types in or presses first (for a group, its first option). */
  ref?: Ref<HTMLElement>;
  /** Reaches the field's root element, merged with its own classes. */
  className?: string;
  'data-testid'?: string;
};

/**
 * Spread on a field's React Aria root: React Aria links a control to its description when the field
 * mounts and again only when told that a description exists, so a hint that appears later (the hint of
 * the option just chosen) would describe nothing. HeroUI's types leave the prop off some fields,
 * though it reaches React Aria on all of them.
 */
export const describes = (description: ReactNode): object => ({ description });

/** The field lives in a form (`FormRoot`, `ActionForm`): its `name` is the key in the form values. */
export type Bound<V> = {
  name: string;
  /** The value an `ActionForm` starts with; in `FormRoot`, `useForm`'s `defaultValues` hold it. */
  defaultValue?: V;
  value?: undefined;
  onChange?: undefined;
  /** Shown instead of the form's own message while set. */
  errorMessage?: string | null;
};

/**
 * The field's owner keeps the value (a filter, a dialog, a flow with its own state): it passes
 * `value` and `onChange`, and the message to show under the field in `errorMessage`.
 */
export type Controlled<V> = {
  value: V;
  onChange: (value: V) => void;
  /** `null` and `undefined` both mean "no error", so a lookup that finds nothing can pass straight through. */
  errorMessage?: string | null;
  /** Names the control for the browser (autofill, a native form post); optional here. */
  name?: string;
  defaultValue?: undefined;
};

export type Binding<V> = Bound<V> | Controlled<V>;

/** Something a form can focus: an element, or a wrapper that focuses the right part of a group. */
export type FocusTarget = { focus: () => void };

/** The value, its setter and its error as a field draws them, from any kind of owner. */
export type FieldState<V> = {
  value: V | undefined;
  onChange: (value: V) => void;
  onBlur: () => void;
  /** Hand it the field's element: the form and the caller's `ref` get the part that takes focus. */
  inputRef: (element: HTMLElement | null) => void;
  /** `undefined` in a native form with nothing to say: the browser's own constraints decide. */
  isInvalid: boolean | undefined;
  errorMessage?: string | null;
  name?: string;
  validationBehavior: 'aria' | 'native';
};

/** How a field named in a form reads and writes its value; `FormRoot` and `ActionForm` provide it. */
export type BoundField = <V>(props: {
  name: string;
  defaultValue?: V;
  children: (
    state: Omit<FieldState<V>, 'validationBehavior' | 'inputRef'> & {
      inputRef?: (target: FocusTarget | null) => void;
    },
  ) => ReactNode;
}) => ReactNode;

type FormBinding = {
  Field: BoundField;
  validationBehavior: 'aria' | 'native';
};

// React Hook Form sits behind this context, in `FormRoot`'s own modules, so a page whose fields are
// all controlled (a filter, a dialog) or posted as FormData never loads it.
export const FormBindingContext = createContext<FormBinding | null>(null);

/** Errors the server sent back, by field name: a field shows its own until the person changes it. */
export type ServerErrors = Readonly<
  Record<string, string | readonly string[] | null | undefined>
>;

/** The server's errors and which answer they are (see `useServerAnswer`): '' while there is none. */
export const ServerErrorsContext = createContext<{
  errors?: ServerErrors;
  answer: string;
}>({ answer: '' });

const FOCUSABLE =
  'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), button:not(:disabled), [role="spinbutton"], [tabindex="0"]';

/** The part of a field that takes focus: the element itself, a group's checked option, or its first. */
export function focusPart(element: HTMLElement): HTMLElement {
  if (element.matches(FOCUSABLE)) return element;
  return (
    element.querySelector<HTMLElement>('input:checked:not(:disabled)') ??
    element.querySelector<HTMLElement>(FOCUSABLE) ??
    element
  );
}

function assign<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
}

function message(error: ServerErrors[string]): string | undefined {
  if (!error) return undefined;
  return typeof error === 'string' ? error : error.join(' ');
}

/**
 * What a set of server errors says, as one string: an owner that builds a new but equal object on
 * every render (a selector over a query's error) has said nothing new.
 */
export function errorsKey(errors: ServerErrors | undefined): string {
  if (!errors) return '';
  const said = Object.entries(errors)
    .map(([name, error]) => [name, message(error)] as const)
    .filter(([, error]) => error)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return said.length ? JSON.stringify(said) : '';
}

// The server's message for a name, until the person edits the field (the answer they edited under is
// remembered, so the next answer from the server shows again).
function useServerError(name: string | undefined) {
  const { errors, answer } = use(ServerErrorsContext);
  const [editedUnder, setEditedUnder] = useState<string>();
  const error =
    name && errors && answer && editedUnder !== answer
      ? message(errors[name])
      : undefined;
  return [error, () => setEditedUnder(answer)] as const;
}

/** Hands a field its state from the form it is in or from its owner, so a field draws once. */
export function WithBinding<V>({
  binding,
  fieldRef,
  onBlur,
  children,
}: {
  binding: Binding<V>;
  fieldRef?: Ref<HTMLElement>;
  onBlur?: () => void;
  children: (state: FieldState<V>) => ReactNode;
}) {
  const form = use(FormBindingContext);
  const [serverError, edited] = useServerError(binding.name);
  const validationBehavior = form?.validationBehavior ?? 'aria';
  // aria: the owner decides alone. native: no message leaves the browser's constraints in charge.
  const invalid = (message: string | null | undefined, owner = false) =>
    message || owner ? true : validationBehavior === 'aria' ? false : undefined;

  if (binding.onChange) {
    const errorMessage = binding.errorMessage || serverError;
    return children({
      value: binding.value,
      onChange: (value) => {
        edited();
        binding.onChange(value);
      },
      onBlur: () => onBlur?.(),
      inputRef: (element) =>
        assign(fieldRef, element ? focusPart(element) : null),
      isInvalid: invalid(errorMessage),
      errorMessage,
      name: binding.name,
      validationBehavior,
    });
  }
  if (!form)
    throw new Error(
      `The field "${binding.name}" has a name but no FormRoot around it: put it in a FormRoot or an ActionForm, or give it value and onChange.`,
    );
  const { Field } = form;
  return (
    <Field<V> name={binding.name} defaultValue={binding.defaultValue}>
      {(state) => {
        const errorMessage =
          binding.errorMessage || serverError || state.errorMessage;
        return children({
          ...state,
          onChange: (value) => {
            edited();
            state.onChange(value);
          },
          onBlur: () => {
            state.onBlur();
            onBlur?.();
          },
          inputRef: (element) => {
            const part = element ? focusPart(element) : null;
            state.inputRef?.(part);
            assign(fieldRef, part);
          },
          isInvalid: invalid(errorMessage, Boolean(state.isInvalid)),
          errorMessage,
          validationBehavior,
        });
      }}
    </Field>
  );
}
