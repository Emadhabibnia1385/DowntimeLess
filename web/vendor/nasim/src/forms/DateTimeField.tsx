'use client';

import {
  DateField,
  DatePicker,
  Description,
  I18nProvider,
  Label,
  TimeField,
} from '@heroui/react';
import { type CalendarDateTime, Time } from '@internationalized/date';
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
import { fromJalaliValue, toJalaliValue } from './jalali';
import { PersianCalendar } from './PersianCalendar';

const root = tv({ base: 'flex w-full flex-col gap-1' });

// In a right-to-left page the segments flow from the right, so the hour landed right of the minute
// («۳۰ : ۱۰», audit F3). There the minute, the colon and the hour are laid out after the date in reverse,
// which puts the hour on the left as a time is written; a left-to-right page keeps the DOM order.
// `:dir()` and not Tailwind's `rtl:`, which also matches a `dir="ltr"` island on a right-to-left page.
const TIME_ORDER = {
  minute: '[&:dir(rtl)]:order-1',
  colon: '[&:dir(rtl)]:order-2',
  hour: '[&:dir(rtl)]:order-3',
  other: '',
} as const;

function timePart(segment: { type: string; text: string }) {
  if (segment.type === 'hour' || segment.type === 'minute') return segment.type;
  return segment.type === 'literal' && segment.text.trim() === ':'
    ? 'colon'
    : 'other';
}

type DateTimeFieldProps = FieldProps &
  Binding<string> & {
    /** Names the calendar popover; «تقویم» by default. */
    calendarLabel?: string;
    /** Names the time box inside it; «ساعت» by default. */
    timeLabel?: string;
    /** The text of the button that empties the field; «پاک کردن» by default. */
    clearLabel?: string;
  };

// A date and a 24-hour time in the Persian calendar with Persian digits. The value stays the
// Gregorian local `YYYY-MM-DDTHH:mm` a form validates and converts, or '' for no date.
export function DateTimeField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  calendarLabel = t.calendar.label,
  timeLabel = t.calendar.time,
  clearLabel = t.calendar.clear,
  ...binding
}: DateTimeFieldProps) {
  return (
    <WithBinding<string>
      binding={binding as Binding<string>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <Picker
          field={field}
          label={label}
          description={description}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          className={className}
          data-testid={testId}
          calendarLabel={calendarLabel}
          timeLabel={timeLabel}
          clearLabel={clearLabel}
        />
      )}
    </WithBinding>
  );
}

type PickerProps = Omit<
  DateTimeFieldProps,
  keyof Binding<string> | 'onBlur' | 'ref'
> & { field: FieldState<string> };

function Picker({
  field,
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  className,
  'data-testid': testId,
  calendarLabel,
  timeLabel,
  clearLabel,
}: PickerProps) {
  const value = field.value ?? '';
  // A stable object per value: a fresh one each render makes the controlled picker re-emit (render loop).
  const current = useMemo(() => toJalaliValue(value), [value]);
  const isEditable = !isDisabled && !isReadOnly;
  return (
    <I18nProvider locale="fa-IR-u-ca-persian">
      <DatePicker<CalendarDateTime>
        {...describes(description)}
        name={field.name}
        value={current}
        onChange={(next) => field.onChange(fromJalaliValue(next))}
        onBlur={field.onBlur}
        granularity="minute"
        hourCycle={24}
        isInvalid={field.isInvalid}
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
            <DateField.Group fullWidth ref={field.inputRef}>
              <DateField.Input>
                {(segment) => (
                  <DateField.Segment
                    segment={segment}
                    className={TIME_ORDER[timePart(segment)]}
                  />
                )}
              </DateField.Input>
              <DateField.Suffix>
                {current && isEditable ? (
                  <ClearDate
                    label={clearLabel}
                    onClear={() => field.onChange('')}
                  />
                ) : null}
                <DatePicker.Trigger>
                  <DatePicker.TriggerIndicator />
                </DatePicker.Trigger>
              </DateField.Suffix>
            </DateField.Group>
            {description ? <Description>{description}</Description> : null}
            <FieldMessage
              message={field.errorMessage}
              limits={{ missing: t.validation.choose }}
            />
            <DatePicker.Popover className="flex min-w-72 flex-col gap-3">
              <OpenLayer />
              <PersianCalendar label={calendarLabel} />
              <TimeField
                className="flex flex-row items-center justify-between gap-3"
                granularity="minute"
                hourCycle={24}
                isDisabled={!current}
                value={current ? new Time(current.hour, current.minute) : null}
                // Driven by the field value, not the picker's internal time state (that pairing loops).
                onChange={(time) => {
                  if (current && time)
                    field.onChange(
                      fromJalaliValue(
                        current.set({ hour: time.hour, minute: time.minute }),
                      ),
                    );
                }}
              >
                {/* Inside the time box, so the label names it (the picker's own label context stops at its popover). */}
                <Label>{timeLabel}</Label>
                {/* A time reads hour then minute left to right, in Persian too (F3: it showed «۳۰ : ۱۰»). */}
                <TimeField.Group variant="secondary" dir="ltr">
                  <TimeField.Input>
                    {(segment) => <TimeField.Segment segment={segment} />}
                  </TimeField.Input>
                </TimeField.Group>
              </TimeField>
            </DatePicker.Popover>
          </>
        )}
      </DatePicker>
    </I18nProvider>
  );
}
