'use client';

import { Form } from '@heroui/react';
import { type ReactNode, useRef, useState, useTransition } from 'react';
import {
  type BoundField,
  FormBindingContext,
  type ServerErrors,
  ServerErrorsContext,
} from './binding';
import {
  FormError,
  useFocusOnServerErrors,
  useServerAnswer,
} from './formErrors';
import { useSubmitGuard } from './submitGuard';
import { SubmittingContext } from './submitting';

// A field named in a native form keeps its own value, from `defaultValue`, and posts it by its name;
// the browser's constraints (required, lengths, a field's own check) validate it.
const NativeField: BoundField = function NativeField({
  name,
  defaultValue,
  children,
}) {
  const [value, setValue] = useState(defaultValue);
  return children({
    value,
    onChange: setValue,
    onBlur: () => {},
    isInvalid: undefined,
    name,
  });
};

const BINDING = { Field: NativeField, validationBehavior: 'native' } as const;

type ActionFormProps = {
  /**
   * Receives the form's `FormData`: a server action, `useActionState`'s dispatch or a handler of your
   * own. It runs in a transition; a promise it returns holds the form pending until it settles.
   */
  action: (formData: FormData) => unknown;
  /** The caller's request is running (`useActionState`'s third value): no second submit meanwhile. */
  isPending?: boolean;
  /** What the server said about each field, by name: shown on the field until it is changed. */
  errors?: ServerErrors;
  /** What the server said about the whole form, above the fields, announced as an alert. */
  formError?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
  'aria-label'?: string;
  'data-testid'?: string;
};

// A form without a form library: fields bound by `name` post their values as FormData, the browser
// checks them (messages in Persian, shown on blur or submit), the first invalid one takes the focus.
export function ActionForm({
  action,
  isPending,
  errors,
  formError,
  children,
  ...props
}: ActionFormProps) {
  const element = useRef<HTMLFormElement>(null);
  const [isRunning, startTransition] = useTransition();
  const guard = useSubmitGuard(isPending);
  const server = useServerAnswer(errors);
  useFocusOnServerErrors(element, server.answer);
  return (
    <FormBindingContext value={BINDING}>
      <ServerErrorsContext value={{ errors, answer: server.answer }}>
        <SubmittingContext value={isRunning || guard.isPending}>
          <Form
            {...props}
            ref={element}
            validationBehavior="native"
            onSubmit={(event) => {
              event.preventDefault();
              if (!guard.start()) return;
              const formData = new FormData(event.currentTarget);
              server.onSubmit();
              startTransition(async () => {
                let returned: unknown;
                try {
                  returned = action(formData);
                  await returned;
                } finally {
                  guard.finish(true, returned);
                }
              });
            }}
          >
            <FormError>{formError}</FormError>
            {children}
          </Form>
        </SubmittingContext>
      </ServerErrorsContext>
    </FormBindingContext>
  );
}
