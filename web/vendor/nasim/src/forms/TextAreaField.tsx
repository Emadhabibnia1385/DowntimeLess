'use client';

import {
  Description,
  Label,
  TextArea,
  TextField as HeroTextField,
} from '@heroui/react';
import type { ComponentProps } from 'react';
import { tv } from 'tailwind-variants';
import {
  type Binding,
  type FieldProps,
  WithBinding,
  describes,
} from './binding';
import { FieldMessage } from './fieldMessage';

const root = tv({ base: '' });

type TextAreaFieldProps = FieldProps &
  Binding<string> &
  Pick<
    ComponentProps<typeof TextArea>,
    'placeholder' | 'rows' | 'maxLength' | 'minLength' | 'autoFocus'
  > & {
    /** "ltr" for a value that is code or a list of addresses. */
    dir?: 'ltr';
  };

// A multi-line TextField: notes, ticket messages. The value is the text as typed.
export function TextAreaField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  rows = 4,
  dir,
  placeholder,
  maxLength,
  minLength,
  autoFocus,
  ...binding
}: TextAreaFieldProps) {
  return (
    <WithBinding<string>
      binding={binding as Binding<string>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <HeroTextField
          {...describes(description)}
          fullWidth
          name={field.name}
          value={field.value ?? ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
          isInvalid={field.isInvalid}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          validationBehavior={field.validationBehavior}
          className={root({ className })}
          data-testid={testId}
        >
          <Label>{label}</Label>
          <TextArea
            ref={field.inputRef}
            fullWidth
            dir={dir}
            rows={rows}
            // It grows with its text (tokens.css); `rows` stays the least height it starts at.
            style={{ minHeight: `calc(${rows}lh + 1rem)` }}
            placeholder={placeholder}
            maxLength={maxLength}
            minLength={minLength}
            autoFocus={autoFocus}
          />
          {description ? <Description>{description}</Description> : null}
          <FieldMessage
            message={field.errorMessage}
            limits={{ minLength, maxLength }}
          />
        </HeroTextField>
      )}
    </WithBinding>
  );
}
