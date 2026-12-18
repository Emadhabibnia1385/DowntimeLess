'use client';

import { FieldError } from '@heroui/react';
import type { FieldErrorRenderProps } from 'react-aria-components/FieldError';
import { formatNumber, validation } from '../strings/base';

/** What a field asks of the browser, so its message can say it in Persian. */
export type Limits = {
  minLength?: number;
  maxLength?: number;
  type?: string;
  /** The words for an empty required field; «این بخش را پر کنید.» by default. */
  missing?: string;
  minValue?: string;
  maxValue?: string;
};

// The browser words its own messages in the device's language; these say the same reason in Persian.
function nativeMessage(
  { validationDetails: details, validationErrors }: FieldErrorRenderProps,
  limits: Limits,
): string {
  const words = validation;
  const count = (value: number | undefined) => formatNumber(value ?? 0);
  if (details.valueMissing) return limits.missing ?? words.required;
  if (details.typeMismatch)
    return limits.type === 'email'
      ? words.email
      : limits.type === 'url'
        ? words.url
        : words.invalid;
  if (details.tooShort) return words.tooShort(count(limits.minLength));
  if (details.tooLong) return words.tooLong(count(limits.maxLength));
  if (details.rangeUnderflow && limits.minValue)
    return words.min(limits.minValue);
  if (details.rangeOverflow && limits.maxValue)
    return words.max(limits.maxValue);
  if (details.patternMismatch) return words.pattern;
  // A field's own check (`validate`) already speaks Persian.
  if (details.customError && validationErrors[0]) return validationErrors[0];
  return words.invalid;
}

/** The message under a field: its owner's or its form's, or the browser's reason said in Persian. */
export function FieldMessage({
  message,
  limits = {},
  className,
}: {
  message?: string | null;
  limits?: Limits;
  className?: string;
}) {
  return (
    <FieldError className={className}>
      {(validation) => message || nativeMessage(validation, limits)}
    </FieldError>
  );
}
