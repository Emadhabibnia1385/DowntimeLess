'use client';

import { Description, Switch } from '@heroui/react';
import { tv } from 'tailwind-variants';
import { t } from '../strings';
import {
  type Binding,
  type FieldProps,
  WithBinding,
  describes,
} from './binding';
import { FieldMessage } from './fieldMessage';

const root = tv({ base: '' });

type SwitchFieldProps = FieldProps & Binding<boolean>;

// An on/off that is saved with the form. A switch that must be on to go on is better a CheckboxField.
export function SwitchField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  ...binding
}: SwitchFieldProps) {
  return (
    <WithBinding<boolean>
      binding={binding as Binding<boolean>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <Switch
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
          className={root({ className })}
          data-testid={testId}
        >
          <Switch.Content className="min-h-(--nasim-tap-target)">
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            {label}
          </Switch.Content>
          {description ? <Description>{description}</Description> : null}
          <FieldMessage
            message={field.errorMessage}
            limits={{ missing: t.validation.check }}
          />
        </Switch>
      )}
    </WithBinding>
  );
}
