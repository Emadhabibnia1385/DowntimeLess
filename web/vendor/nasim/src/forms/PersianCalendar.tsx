'use client';

import { Calendar } from '@heroui/react';
import type { CalendarDate } from '@internationalized/date';
import { BackIcon, ForwardIcon } from '../icons';
import { t } from '../strings';
import { MonthFirst } from './dateParts';

/**
 * One month of the Persian calendar, as `DateField` and `DateTimeField` show it: one tab stop (a grid
 * moved through with the arrow keys), each day named in Persian («شنبه ۱۸ مهر ۱۴۰۵»), months and years
 * picked from its header. It must sit under `I18nProvider locale="fa-IR-u-ca-persian"`.
 */
export function PersianCalendar({
  label = t.calendar.label,
  minValue,
  maxValue,
}: {
  label?: string;
  minValue?: CalendarDate | null;
  maxValue?: CalendarDate | null;
}) {
  return (
    // HeroUI's calendar sets its own 1900–2099 bounds as props, which win over the picker's: the
    // field's bounds are passed again here, or days outside them could be picked.
    <Calendar
      aria-label={label}
      minValue={minValue ?? undefined}
      maxValue={maxValue ?? undefined}
    >
      <Calendar.Header>
        {/* HeroUI names this button in English; with no aria-label its name is its text. */}
        <Calendar.YearPickerTrigger aria-label={undefined}>
          <Calendar.YearPickerTriggerHeading>
            {({ monthYear }) => <MonthFirst heading={monthYear} />}
          </Calendar.YearPickerTriggerHeading>
          <span className="sr-only">، {t.calendar.selectYear}</span>
          <Calendar.YearPickerTriggerIndicator />
        </Calendar.YearPickerTrigger>
        {/* HeroUI un-turns its chevrons inside a picker: these turn themselves. */}
        <Calendar.NavButton slot="previous">
          <BackIcon className="size-4 rtl:rotate-180" />
        </Calendar.NavButton>
        <Calendar.NavButton slot="next">
          <ForwardIcon className="size-4 rtl:rotate-180" />
        </Calendar.NavButton>
      </Calendar.Header>
      {/* Narrow weekday names (ش ی د س چ پ ج): full Persian names do not fit seven columns. */}
      <Calendar.Grid weekdayStyle="narrow">
        <Calendar.GridHeader>
          {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
        </Calendar.GridHeader>
        <Calendar.GridBody>
          {(date) => <Calendar.Cell date={date} />}
        </Calendar.GridBody>
      </Calendar.Grid>
      <Calendar.YearPickerGrid>
        <Calendar.YearPickerGridBody>
          {({ year }) => <Calendar.YearPickerCell year={year} />}
        </Calendar.YearPickerGridBody>
      </Calendar.YearPickerGrid>
    </Calendar>
  );
}
