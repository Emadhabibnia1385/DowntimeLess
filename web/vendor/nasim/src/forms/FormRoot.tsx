'use client';

import { Form } from '@heroui/react';
import { type ReactNode, useRef } from 'react';
import {
  type FieldValues,
  FormProvider,
  type UseFormReturn,
  useFormState,
} from 'react-hook-form';
import './persianZod';
import {
  FormBindingContext,
  type ServerErrors,
  ServerErrorsContext,
} from './binding';
import { BoundField } from './boundField';
import {
  FormError,
  useFocusOnServerErrors,
  useServerAnswer,
} from './formErrors';
import { useSubmitGuard } from './submitGuard';
import { SubmittingContext } from './submitting';

const BINDING = { Field: BoundField, validationBehavior: 'aria' } as const;

type FormRootProps<T extends FieldValues> = {
  /** What `useForm` returned: the fields inside bind to it by `name`. */
  form: UseFormReturn<T>;
  /**
   * Runs with the validated values. A promise it returns holds the form pending until it settles;
   * with a mutation's `mutate`, which returns nothing, pass the mutation's `isPending` too.
   */
  onSubmit: (values: T) => unknown;
  /** The caller's request is running (`mutation.isPending`): the form is pending and takes no submit. */
  isPending?: boolean;
  /** What the server said about each field, by name: shown on the field until it is changed. */
  errors?: ServerErrors;
  /** What the server said about the whole form, above the fields, announced as an alert. */
  formError?: ReactNode;
  /** The fields and the `SubmitButton`, laid out as the screen needs. */
  children: ReactNode;
  className?: string;
  id?: string;
  'aria-label'?: string;
  'data-testid'?: string;
};

// One <form> for React Hook Form + Zod: context for fields, ARIA-only validation, one press, one submit.
export function FormRoot<T extends FieldValues>({
  form,
  onSubmit,
  isPending,
  errors,
  formError,
  children,
  ...props
}: FormRootProps<T>) {
  const element = useRef<HTMLFormElement>(null);
  // Subscribed here, in the component that renders the form, so it re-renders by itself.
  const { isSubmitting } = useFormState({ control: form.control });
  const guard = useSubmitGuard(isPending);
  const server = useServerAnswer(errors);
  useFocusOnServerErrors(element, server.answer);
  return (
    <FormProvider {...form}>
      <FormBindingContext value={BINDING}>
        <ServerErrorsContext value={{ errors, answer: server.answer }}>
          <SubmittingContext value={isSubmitting || guard.isPending}>
            <Form
              {...props}
              ref={element}
              validationBehavior="aria"
              onSubmit={(event) => {
                if (!guard.start()) {
                  event.preventDefault();
                  return;
                }
                let returned: unknown;
                let valid = false;
                return form
                  .handleSubmit(async (values) => {
                    valid = true;
                    server.onSubmit();
                    returned = onSubmit(values);
                    await returned;
                  })(event)
                  .finally(() => guard.finish(valid, returned));
              }}
            >
              <FormError>{formError}</FormError>
              {children}
            </Form>
          </SubmittingContext>
        </ServerErrorsContext>
      </FormBindingContext>
    </FormProvider>
  );
}

/**
 * The fields of a form whose submit lives elsewhere (Telegram's MainButton, a sheet's footer): they bind
 * by `name` as in `FormRoot`, with no `<form>` of its own, so a small form of its own may sit inside.
 */
export function FormFields<T extends FieldValues>({
  form,
  children,
}: {
  /** What `useForm` returned: the fields inside bind to it by `name`. */
  form: UseFormReturn<T>;
  /** The fields. There is no `<form>` here: the caller submits through `form.handleSubmit`. */
  children: ReactNode;
}) {
  return (
    <FormProvider {...form}>
      <FormBindingContext value={BINDING}>{children}</FormBindingContext>
    </FormProvider>
  );
}
