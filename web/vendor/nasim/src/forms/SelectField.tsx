'use client';

import { Description, Label, ListBox } from '@heroui/react';
import { tv } from 'tailwind-variants';
import { Select } from '../primitives';
import { t } from '../strings';
import {
  type Binding,
  type FieldProps,
  WithBinding,
  describes,
} from './binding';
import { FieldMessage } from './fieldMessage';

const root = tv({ base: '' });

type SelectFieldProps = FieldProps &
  Binding<string | null> & {
    /** The choices, in the order shown; `value` is what the form holds, `label` what the person reads. */
    options: readonly { value: string; label: string; isDisabled?: boolean }[];
    /** Defaults to «انتخاب کنید». */
    placeholder?: string;
  };

// In a form the value is the chosen option's `value`, or undefined while nothing is chosen. Controlled,
// it is that string or null.
export function SelectField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  options,
  placeholder,
  ...binding
}: SelectFieldProps) {
  return (
    <WithBinding<string | null>
      binding={binding as Binding<string | null>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <Select
          fullWidth
          {...describes(description)}
          name={field.name}
          placeholder={placeholder}
          value={field.value ?? null}
          // A closed select still chooses with the arrow keys and by typing: read-only, those change nothing.
          onChange={(key) => {
            if (!isReadOnly) field.onChange(key === null ? null : String(key));
          }}
          onBlur={field.onBlur}
          isInvalid={field.isInvalid}
          isRequired={isRequired}
          isDisabled={isDisabled}
          // React Aria's select has no read-only state: it stays focusable and simply does not open.
          isOpen={isReadOnly ? false : undefined}
          data-readonly={isReadOnly || undefined}
          className={root({ className })}
          data-testid={testId}
          disabledKeys={options
            .filter((option) => option.isDisabled)
            .map((option) => option.value)}
          validationBehavior={field.validationBehavior}
        >
          <Label>
            {label}
            {isRequired ? (
              <span className="sr-only">، {t.validation.requiredMark}</span>
            ) : null}
          </Label>
          <Select.Trigger ref={field.inputRef}>
            <Select.Value />
            {isReadOnly ? null : <Select.Indicator />}
          </Select.Trigger>
          {description ? <Description>{description}</Description> : null}
          <FieldMessage
            message={field.errorMessage}
            limits={{ missing: t.validation.choose }}
          />
          <Select.Popover>
            <ListBox>
              {options.map((option) => (
                <ListBox.Item
                  key={option.value}
                  id={option.value}
                  textValue={option.label}
                >
                  {option.label}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
      )}
    </WithBinding>
  );
}
