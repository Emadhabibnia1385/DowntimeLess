'use client';

import { Description, TextField as HeroTextField, Label } from '@heroui/react';
import { useState } from 'react';
import { tv } from 'tailwind-variants';
import { normalizeMobile, toLatinDigits } from '../strings/digits';
import { fieldWords } from '../strings/fields';
import {
  type Binding,
  type FieldProps,
  type FieldState,
  WithBinding,
  describes,
} from './binding';
import { FieldInput } from './FieldInput';
import { FieldMessage } from './fieldMessage';

const root = tv({ base: '' });

type PhoneFormat = 'e164' | 'local';

// Its home is the server-safe digits module; this name stays for the code that imported it from here.
export { normalizeMobile };

type PhoneFieldProps = FieldProps &
  Binding<string> & {
    /** The one form the value takes; `e164` (`+989121234567`) by default. */
    format?: PhoneFormat;
    placeholder?: string;
    autoFocus?: boolean;
  };

// The value is the number in `format` once it is a mobile number, and what was typed (Latin digits)
// until then, so a schema can say what is wrong; '' when the box is empty.
export function PhoneField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  format = 'e164',
  placeholder,
  autoFocus,
  ...binding
}: PhoneFieldProps) {
  return (
    <WithBinding<string>
      binding={binding as Binding<string>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <PhoneBox
          field={field}
          label={label}
          description={description}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          className={className}
          testId={testId}
          format={format}
          placeholder={placeholder}
          autoFocus={autoFocus}
        />
      )}
    </WithBinding>
  );
}

type BoxProps = Omit<
  PhoneFieldProps,
  keyof Binding<string> | 'onBlur' | 'ref' | 'data-testid' | 'format'
> & { field: FieldState<string>; format: PhoneFormat; testId?: string };

// A number as a person writes it, whatever form the owner keeps it in.
const shown = (value: string) =>
  normalizeMobile(value, 'local') ?? toLatinDigits(value).trim();

const valueOf = (text: string, format: PhoneFormat) =>
  normalizeMobile(text, format) ?? toLatinDigits(text).trim();

function PhoneBox({
  field,
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  className,
  testId,
  format,
  placeholder,
  autoFocus,
}: BoxProps) {
  const value = field.value ?? '';
  const [text, setText] = useState(() => shown(value));
  // The last value the box received or wrote: the box follows its owner only when the owner's value
  // differs from it, never from a parse of the text (a saved '09121234567' under e164 does not survive
  // the round trip, and would be set again on every render).
  const [known, setKnown] = useState(value);
  if (value !== known) {
    setKnown(value);
    setText(shown(value));
  }
  return (
    <>
      {field.name ? (
        <input type="hidden" name={field.name} value={value} />
      ) : null}
      <HeroTextField
        fullWidth
        {...describes(description)}
        type="tel"
        value={text}
        onChange={(next) => {
          const latin = toLatinDigits(next);
          const written = valueOf(latin, format);
          setText(latin);
          setKnown(written);
          field.onChange(written);
        }}
        onBlur={field.onBlur}
        isInvalid={field.isInvalid}
        isRequired={isRequired}
        isDisabled={isDisabled}
        isReadOnly={isReadOnly}
        validationBehavior={field.validationBehavior}
        validate={
          field.validationBehavior === 'native'
            ? (current) =>
                current.trim() && !normalizeMobile(current, format)
                  ? fieldWords.phone.invalid
                  : null
            : undefined
        }
        className={root({ className })}
        data-testid={testId}
      >
        <Label>{label}</Label>
        <FieldInput
          ref={field.inputRef}
          dir="ltr"
          className="text-end"
          inputMode="tel"
          autoComplete="tel"
          spellCheck={false}
          placeholder={placeholder}
          autoFocus={autoFocus}
        />
        {description ? <Description>{description}</Description> : null}
        <FieldMessage message={field.errorMessage} />
      </HeroTextField>
    </>
  );
}
