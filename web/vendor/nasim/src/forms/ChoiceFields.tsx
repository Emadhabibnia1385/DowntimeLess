'use client';

import {
  Checkbox,
  CheckboxGroup,
  Description,
  Label,
  Radio,
  RadioGroup,
} from '@heroui/react';
import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';
import { t } from '../strings';
import {
  type Binding,
  type FieldProps,
  WithBinding,
  describes,
} from './binding';
import { FieldMessage } from './fieldMessage';

const group = tv({ base: 'flex flex-col gap-2' });
const single = tv({ base: '' });

type ChoiceOption = {
  value: string;
  label: ReactNode;
  /** One line under the label, said to a screen reader with it. */
  description?: ReactNode;
  isDisabled?: boolean;
};

type ChoiceGroupProps = FieldProps & {
  options: readonly ChoiceOption[];
};

type RadioGroupFieldProps = ChoiceGroupProps & Binding<string>;
type CheckboxGroupFieldProps = ChoiceGroupProps & Binding<string[]>;
type CheckboxFieldProps = Omit<FieldProps, 'label'> &
  Binding<boolean> &
  (
    | { label: ReactNode; children?: undefined }
    /** @deprecated Pass the words as `label`, as every other field does. */
    | { label?: undefined; children: ReactNode }
  );

/** One of a few choices, each a radio with its label (and a line under it): a few words each. */
export function RadioGroupField({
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
  ...binding
}: RadioGroupFieldProps) {
  return (
    <WithBinding<string>
      binding={binding as Binding<string>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <RadioGroup
          {...describes(description)}
          ref={field.inputRef}
          name={field.name}
          // null, not '': a value no radio has leaves none of them reachable with Tab.
          value={field.value || null}
          onChange={field.onChange}
          onBlur={field.onBlur}
          isInvalid={field.isInvalid}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          validationBehavior={field.validationBehavior}
          className={group({ className })}
          data-testid={testId}
        >
          <Label>{label}</Label>
          {description ? <Description>{description}</Description> : null}
          {options.map((option) => (
            <Radio
              key={option.value}
              value={option.value}
              isDisabled={option.isDisabled}
            >
              <Radio.Content>
                <Radio.Control>
                  <Radio.Indicator />
                </Radio.Control>
                <Label>{option.label}</Label>
              </Radio.Content>
              {option.description ? (
                <Description>{option.description}</Description>
              ) : null}
            </Radio>
          ))}
          <FieldMessage
            message={field.errorMessage}
            limits={{ missing: t.validation.choose }}
          />
        </RadioGroup>
      )}
    </WithBinding>
  );
}

/** Any of a few choices: the value is the list of chosen option values. */
export function CheckboxGroupField({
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
  ...binding
}: CheckboxGroupFieldProps) {
  return (
    <WithBinding<string[]>
      binding={binding as Binding<string[]>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <CheckboxGroup
          {...describes(description)}
          ref={field.inputRef}
          name={field.name}
          value={field.value ?? []}
          onChange={field.onChange}
          onBlur={field.onBlur}
          isInvalid={field.isInvalid}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          validationBehavior={field.validationBehavior}
          className={group({ className })}
          data-testid={testId}
        >
          <Label>{label}</Label>
          {description ? <Description>{description}</Description> : null}
          {options.map((option) => (
            <Checkbox
              key={option.value}
              value={option.value}
              isDisabled={option.isDisabled}
            >
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <Label>{option.label}</Label>
              </Checkbox.Content>
              {option.description ? (
                <Description>{option.description}</Description>
              ) : null}
            </Checkbox>
          ))}
          <FieldMessage
            message={field.errorMessage}
            limits={{ missing: t.validation.choose }}
          />
        </CheckboxGroup>
      )}
    </WithBinding>
  );
}

/** One yes or no that is part of a form (consent, «I have read»). */
export function CheckboxField({
  label,
  children,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  ...binding
}: CheckboxFieldProps) {
  return (
    <WithBinding<boolean>
      binding={binding as Binding<boolean>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <Checkbox
          {...describes(description)}
          inputRef={field.inputRef}
          name={field.name}
          isSelected={Boolean(field.value)}
          onChange={field.onChange}
          onBlur={field.onBlur}
          isInvalid={field.isInvalid}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          validationBehavior={field.validationBehavior}
          className={single({ className })}
          data-testid={testId}
        >
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            <Label>{label ?? children}</Label>
          </Checkbox.Content>
          {description ? <Description>{description}</Description> : null}
          <FieldMessage
            message={field.errorMessage}
            limits={{ missing: t.validation.check }}
          />
        </Checkbox>
      )}
    </WithBinding>
  );
}
