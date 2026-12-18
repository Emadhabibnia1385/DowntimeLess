'use client';

import {
  Description,
  TextField as HeroTextField,
  InputGroup,
  Label,
} from '@heroui/react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { tv } from 'tailwind-variants';
import { formatNumber, t } from '../strings';
import { formatAmount, parseAmount, toLatinDigits } from '../strings/digits';
import {
  type Binding,
  type Bound,
  type Controlled,
  type FieldProps,
  type FieldState,
  WithBinding,
  describes,
} from './binding';
import { FieldMessage } from './fieldMessage';

const root = tv({ base: '' });

type Unit = 'toman' | 'rial';

/**
 * What a controlled owner may hold. An API that keeps rial as text passes its money string
 * (`'1250000'`), and one with nothing stored passes `null`; the field shows either and writes back a
 * whole number (or `undefined`) only once the person edits. A string past fifteen digits is more
 * than the box holds: it shows the first fifteen, and until the person edits the owner's value, and
 * what a form posts under `name`, is still the whole string.
 */
type AmountValue = number | string | null | undefined;

type AmountBinding =
  | Bound<number | undefined>
  | (Omit<Controlled<number | undefined>, 'value'> & { value: AmountValue });

type AmountFieldProps = FieldProps &
  AmountBinding & {
    /** The money the figure is in: shown after it and said with the label. The caller decides. */
    unit: Unit;
    /** The smallest amount; `1` by default (no zero, no negative). `0` allows zero, a negative allows debts. */
    minValue?: number;
    maxValue?: number;
    placeholder?: string;
    autoFocus?: boolean;
  };

const DIGIT = /[0-9۰-۹٠-٩]/;
const MINUS = /^[\s\p{Cf}]*[-−]/u;

// The other unit's word in a pasted text: Persian, its colloquial or Arabic spelling, the sign, or Latin.
// A word of its own, so «سریال» is not rial.
const OTHER_UNIT: Record<Unit, { word: RegExp; unit: Unit }> = {
  toman: {
    word: /(?<!\p{L})(?:ر[یي]ال|irr(?!\p{L})|rials?(?!\p{L}))|﷼/iu,
    unit: 'rial',
  },
  rial: {
    word: /(?<!\p{L})(?:توم[اآ]?ن|irt(?!\p{L})|tomans?(?!\p{L}))/iu,
    unit: 'toman',
  },
};
// «۵۰۰ هزار», «۲ میلیون»: the digits alone are a thousandth or a millionth of the amount. Persian, the
// common «ملیون» and the Arabic spellings; a word of its own, so «هزارتو» is not one.
const SCALE_WORD = /(?<!\p{L})(?:هزار|م[یي]?ل[یي](?:ون|ارد))(?!\p{L})/u;
// Points between whole groups of three («200.000», «1.500.000») group the figure; they are not a fraction.
const POINT_GROUPS = /^\D*[1-9]\d{0,2}(?:\.\d{3})+(?![.,\d])\D*$/;
// Such a figure somewhere in a text that holds more digits: which of them is the amount is a guess.
const HOLDS_GROUPS = /(?<![\d.])[1-9]\d{0,2}(?:\.\d{3})+(?!\d)/;

// A typed or pasted text as the box reads it: grouping points removed, everything else as it is.
// Null when it holds a figure grouped by points and other figures beside it.
function ungrouped(raw: string): string | null {
  const latin = toLatinDigits(raw);
  if (POINT_GROUPS.test(latin)) return raw.replaceAll('.', '');
  return HOLDS_GROUPS.test(latin) ? null : raw;
}

// What the box shows for a value: grouped Persian digits, a plain minus first (the box is left to right).
function display(value: number | undefined, negative = false): string {
  if (value === undefined) return negative ? '-' : '';
  return (value < 0 ? '-' : '') + formatNumber(Math.abs(value));
}

// What an owner may hold, shown as the box would: a money string (rial kept exact as text), null, a
// fraction (its whole part) or a number past fifteen digits are shown, never refused.
function shown(value: unknown): string {
  if (typeof value === 'string') return display(parseAmount(value));
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  return display(Math.trunc(value));
}

// Where the caret goes: after as many digits as stood before it in what was typed.
function caretAfter(digits: number, text: string): number {
  if (digits === 0) return text.startsWith('-') ? 1 : 0;
  let seen = 0;
  for (let index = 0; index < text.length; index += 1)
    if (DIGIT.test(text[index] as string) && ++seen === digits)
      return index + 1;
  return text.length;
}

// Money, typed. The value is a whole number (rial and toman have no fractions here), or undefined while
// the box is empty; digits are grouped as they are typed without the caret jumping.
export function AmountField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  unit,
  minValue = 1,
  maxValue,
  placeholder,
  autoFocus,
  ...binding
}: AmountFieldProps) {
  return (
    <WithBinding<number | undefined>
      binding={binding as Binding<number | undefined>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <AmountBox
          field={field}
          label={label}
          description={description}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          className={className}
          testId={testId}
          unit={unit}
          minValue={minValue}
          maxValue={maxValue}
          placeholder={placeholder}
          autoFocus={autoFocus}
        />
      )}
    </WithBinding>
  );
}

type BoxProps = Omit<
  AmountFieldProps,
  keyof AmountBinding | 'onBlur' | 'ref' | 'data-testid'
> & {
  field: FieldState<number | undefined>;
  minValue: number;
  testId?: string;
};

function AmountBox({
  field,
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  className,
  testId,
  unit,
  minValue,
  maxValue,
  placeholder,
  autoFocus,
}: BoxProps) {
  const unitId = useId();
  const input = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);
  const [text, setText] = useState(() => shown(field.value));
  // The last value the box received or wrote. The box follows its owner only when the owner's value
  // differs from it, never from a parse of the text: a value that does not survive the round trip
  // (null, '1250000', 1250.5) would otherwise be set again on every render.
  const [known, setKnown] = useState<unknown>(field.value);
  // Why the last text was not taken. The box is emptied with it, so an older figure is never sent as
  // if it were the new one.
  const [refused, setRefused] = useState<string | null>(null);
  // The range said once the box is left. A native form's browser check says it there; with a form
  // library or an owner the figure is still theirs to refuse, but 99 billion against a 500 million
  // ceiling was taken in silence (audit F6).
  const [outOfRange, setOutOfRange] = useState<string | null>(null);
  const allowsNegative = minValue < 0;
  const rangeOf = (value: number | undefined) => {
    if (value === undefined) return null;
    if (value < minValue) return t.validation.min(formatAmount(minValue, unit));
    if (maxValue !== undefined && value > maxValue)
      return t.validation.max(formatAmount(maxValue, unit));
    return null;
  };
  if (!Object.is(field.value, known)) {
    setKnown(field.value);
    setText(shown(field.value));
    setOutOfRange(null);
    // An owner that holds the emptied box as '' or null keeps the reason on screen.
    if (shown(field.value) !== '') setRefused(null);
  }

  useLayoutEffect(() => {
    if (caret.current === null || !input.current) return;
    input.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const refuse = (reason: string) => {
    setRefused(reason);
    setText('');
    setKnown(undefined);
    field.onChange(undefined);
  };

  const onType = (raw: string) => {
    // A figure in the other unit would be read as ten times, or a tenth of, what was meant.
    const other = OTHER_UNIT[unit];
    if (other.word.test(raw)) {
      refuse(t.amount.wrongUnit(t.amount[other.unit], t.amount[unit]));
      return;
    }
    if (SCALE_WORD.test(raw)) {
      refuse(t.amount.scaleWord);
      return;
    }
    const read = ungrouped(raw);
    if (read === null) {
      refuse(t.amount.unclear);
      return;
    }
    setRefused(null);
    setOutOfRange(null);
    const at = input.current?.selectionStart ?? raw.length;
    const digits = [...raw.slice(0, at)].filter((c) => DIGIT.test(c)).length;
    const negative = allowsNegative && MINUS.test(toLatinDigits(raw));
    const parsed = parseAmount(read);
    const value =
      parsed === undefined
        ? undefined
        : negative
          ? -Math.abs(parsed)
          : Math.abs(parsed);
    const next = display(value, negative);
    caret.current = caretAfter(digits, next);
    setText(next);
    setKnown(value);
    field.onChange(value);
  };

  return (
    <>
      {field.name ? (
        <input type="hidden" name={field.name} value={field.value ?? ''} />
      ) : null}
      <HeroTextField
        fullWidth
        {...describes(description)}
        aria-labelledby={unitId}
        value={text}
        onChange={onType}
        onBlur={() => {
          if (field.validationBehavior === 'aria')
            setOutOfRange(rangeOf(parseAmount(text)));
          field.onBlur();
        }}
        isInvalid={refused || outOfRange ? true : field.isInvalid}
        isRequired={isRequired}
        isDisabled={isDisabled}
        isReadOnly={isReadOnly}
        validationBehavior={field.validationBehavior}
        // A native form checks the range as the browser does; otherwise it is said on blur (above).
        validate={
          field.validationBehavior === 'native'
            ? (current) => rangeOf(parseAmount(current))
            : undefined
        }
        className={root({ className })}
        data-testid={testId}
      >
        <Label>{label}</Label>
        <InputGroup fullWidth>
          <InputGroup.Input
            ref={(element) => {
              input.current = element;
              field.inputRef(element);
            }}
            dir="ltr"
            // A minus is not on a phone's numeric pad: a field that takes debts asks for the full keyboard.
            inputMode={allowsNegative ? 'text' : 'numeric'}
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholder}
            autoFocus={autoFocus}
            className="text-end tabular-nums"
          />
          <InputGroup.Suffix id={unitId}>{t.amount[unit]}</InputGroup.Suffix>
        </InputGroup>
        {description ? <Description>{description}</Description> : null}
        <FieldMessage message={refused ?? field.errorMessage ?? outOfRange} />
        {/* Said at once: the focus stays in the box, which a screen reader does not re-read. */}
        {refused ? (
          <span role="alert" className="sr-only">
            {refused}
          </span>
        ) : null}
      </HeroTextField>
    </>
  );
}
