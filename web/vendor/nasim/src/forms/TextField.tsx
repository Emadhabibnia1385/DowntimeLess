'use client';

import { Description, Label, TextField as HeroTextField } from '@heroui/react';
import type { ComponentProps } from 'react';
import { tv } from 'tailwind-variants';
import {
  type Binding,
  type FieldProps,
  WithBinding,
  describes,
} from './binding';
import { FieldInput } from './FieldInput';
import { FieldMessage } from './fieldMessage';

const root = tv({ base: '' });

type TextFieldProps = FieldProps &
  Binding<string> &
  Pick<
    ComponentProps<typeof FieldInput>,
    | 'type'
    | 'placeholder'
    | 'autoComplete'
    | 'inputMode'
    | 'maxLength'
    | 'minLength'
    | 'autoFocus'
    | 'spellCheck'
  > & {
    /** "ltr" for emails, usernames and links: Latin text types and aligns correctly. */
    dir?: 'ltr';
  };

// In a form by `name`, or controlled by `value` and `onChange` (a filter, a dialog, a flow).
export function TextField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  dir,
  type,
  placeholder,
  autoComplete,
  inputMode,
  maxLength,
  minLength,
  autoFocus,
  spellCheck,
  ...binding
}: TextFieldProps) {
  return (
    <WithBinding<string>
      binding={binding as Binding<string>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <HeroTextField
          fullWidth
          {...describes(description)}
          name={field.name}
          value={field.value ?? ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
          isInvalid={field.isInvalid}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          validationBehavior={field.validationBehavior}
          type={type}
          className={root({ className })}
          data-testid={testId}
        >
          <Label>{label}</Label>
          <FieldInput
            ref={field.inputRef}
            dir={dir}
            className={dir === 'ltr' ? 'text-end' : undefined}
            placeholder={placeholder}
            autoComplete={autoComplete}
            inputMode={inputMode}
            maxLength={maxLength}
            minLength={minLength}
            autoFocus={autoFocus}
            // an address, a username or a link is not a word to correct
            spellCheck={spellCheck ?? (dir === 'ltr' ? false : undefined)}
          />
          {description ? <Description>{description}</Description> : null}
          <FieldMessage
            message={field.errorMessage}
            limits={{ minLength, maxLength, type }}
          />
        </HeroTextField>
      )}
    </WithBinding>
  );
}
