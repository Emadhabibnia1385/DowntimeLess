'use client';

import {
  DatePicker,
  Description,
  DateField as HeroDateField,
  I18nProvider,
  Label,
} from '@heroui/react';
import type { CalendarDate } from '@internationalized/date';
import { useMemo } from 'react';
import { tv } from 'tailwind-variants';
import { OpenLayer } from '../providers/OpenLayer';
import { t } from '../strings';
import {
  type Binding,
  type FieldProps,
  type FieldState,
  WithBinding,
  describes,
} from './binding';
import { ClearDate } from './dateParts';
import { FieldMessage } from './fieldMessage';
import { fromJalaliDate, toJalaliDate } from './jalali';
import { PersianCalendar } from './PersianCalendar';

const root = tv({ base: 'flex w-full flex-col gap-1' });

// A day as a sentence says it, for the messages about the range: «۱۸ مهر ۱۴۰۵».
const dayWords = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});
const say = (iso: string | undefined) =>
  iso && toJalaliDate(iso)
    ? dayWords.format(new Date(`${iso}T00:00Z`))
    : undefined;

type DateFieldProps = FieldProps &
  Binding<string> & {
    /** The first day that may be chosen, `YYYY-MM-DD`. */
    minValue?: string;
    /** The last day that may be chosen, `YYYY-MM-DD`. */
    maxValue?: string;
    /** Names the calendar popover; «تقویم» by default. */
    calendarLabel?: string;
    /** The text of the button that empties the field; «پاک کردن» by default. */
    clearLabel?: string;
  };

// One day in the Persian calendar, typed in its segments or picked from the calendar. The value is the
// Gregorian `YYYY-MM-DD` a form validates and an API reads, or '' for none.
export function DateField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  minValue,
  maxValue,
  calendarLabel = t.calendar.label,
  clearLabel = t.calendar.clear,
  ...binding
}: DateFieldProps) {
  return (
    <WithBinding<string>
      binding={binding as Binding<string>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <DayPicker
          field={field}
          label={label}
          description={description}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          className={className}
          data-testid={testId}
          minValue={minValue}
          maxValue={maxValue}
          calendarLabel={calendarLabel}
          clearLabel={clearLabel}
        />
      )}
    </WithBinding>
  );
}

type DayPickerProps = Omit<
  DateFieldProps,
  keyof Binding<string> | 'onBlur' | 'ref'
> & { field: FieldState<string> };

function DayPicker({
  field,
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  className,
  'data-testid': testId,
  minValue,
  maxValue,
  calendarLabel,
  clearLabel,
}: DayPickerProps) {
  const value = field.value ?? '';
  // Stable objects per string: a fresh one each render makes the controlled picker re-emit.
  const current = useMemo(() => toJalaliDate(value), [value]);
  const min = useMemo(
    () => (minValue ? toJalaliDate(minValue) : null),
    [minValue],
  );
  const max = useMemo(
    () => (maxValue ? toJalaliDate(maxValue) : null),
    [maxValue],
  );
  const isEditable = !isDisabled && !isReadOnly;
  return (
    <I18nProvider locale="fa-IR-u-ca-persian">
      <DatePicker<CalendarDate>
        {...describes(description)}
        name={field.name}
        value={current}
        onChange={(next) => field.onChange(fromJalaliDate(next))}
        onBlur={field.onBlur}
        minValue={min ?? undefined}
        maxValue={max ?? undefined}
        // false would override React Aria's own range check: a typed day outside the range is said too.
        isInvalid={field.isInvalid || undefined}
        isRequired={isRequired}
        isDisabled={isDisabled}
        isReadOnly={isReadOnly}
        validationBehavior={field.validationBehavior}
        className={root({ className })}
        data-testid={testId}
      >
        {() => (
          <>
            <Label>{label}</Label>
            <HeroDateField.Group fullWidth ref={field.inputRef}>
              <HeroDateField.Input>
                {(segment) => <HeroDateField.Segment segment={segment} />}
              </HeroDateField.Input>
              <HeroDateField.Suffix>
                {current && isEditable ? (
                  <ClearDate
                    label={clearLabel}
                    onClear={() => field.onChange('')}
                  />
                ) : null}
                <DatePicker.Trigger>
                  <DatePicker.TriggerIndicator />
                </DatePicker.Trigger>
              </HeroDateField.Suffix>
            </HeroDateField.Group>
            {description ? <Description>{description}</Description> : null}
            <FieldMessage
              message={field.errorMessage}
              limits={{
                missing: t.validation.choose,
                minValue: say(minValue),
                maxValue: say(maxValue),
              }}
            />
            <DatePicker.Popover className="flex min-w-72 flex-col gap-3">
              <OpenLayer />
              <PersianCalendar
                label={calendarLabel}
                minValue={min}
                maxValue={max}
              />
            </DatePicker.Popover>
          </>
        )}
      </DatePicker>
    </I18nProvider>
  );
}
