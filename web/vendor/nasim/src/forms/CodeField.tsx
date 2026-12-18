'use client';

import { Description, TextField as HeroTextField, Label } from '@heroui/react';
import { type ReactNode, useRef } from 'react';
import { Input } from 'react-aria-components/Input';
import { tv } from 'tailwind-variants';
import { formatNumber } from '../strings';
import { toLatinDigits, toPersianDigits } from '../strings/digits';
import { fieldWords } from '../strings/fields';
import {
  type Binding,
  type FieldProps,
  WithBinding,
  describes,
} from './binding';
import { FieldMessage } from './fieldMessage';

const root = tv({ base: '' });

type CodeFieldProps = FieldProps &
  Binding<string> & {
    /** How many digits the code has; 6 by default. */
    length?: number;
    /** The last digit arrived (typed, pasted or filled from the SMS): once per complete code. */
    onComplete?: (code: string) => void;
    autoFocus?: boolean;
  };

// A one-time code in one input drawn as `length` cells: the phone offers the code from the SMS, a paste fills it, Persian digits
// count. The value is the code's Latin digits, at most `length` of them.
export function CodeField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  length = 6,
  onComplete,
  autoFocus,
  ...binding
}: CodeFieldProps) {
  // The code that was last reported complete, so a re-render or the same code again says nothing.
  const completed = useRef<string | null>(null);
  return (
    <WithBinding<string>
      binding={binding as Binding<string>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => {
        const take = (text: string) => {
          const code = toLatinDigits(text).replace(/\D/g, '').slice(0, length);
          field.onChange(code);
          if (code.length < length) completed.current = null;
          else if (completed.current !== code) {
            completed.current = code;
            onComplete?.(code);
          }
        };
        return (
          <HeroTextField
            fullWidth
            {...describes(description)}
            name={field.name}
            value={field.value ?? ''}
            onChange={take}
            onBlur={field.onBlur}
            isInvalid={field.isInvalid}
            isRequired={isRequired}
            isDisabled={isDisabled}
            isReadOnly={isReadOnly}
            validationBehavior={field.validationBehavior}
            validate={
              field.validationBehavior === 'native'
                ? (code) =>
                    code && code.length < length
                      ? fieldWords.code.incomplete(formatNumber(length))
                      : null
                : undefined
            }
            className={root({ className })}
            data-testid={testId}
          >
            <Label>{label}</Label>
            <Cells code={field.value ?? ''} length={length}>
              <Input
                ref={field.inputRef}
                dir="ltr"
                className="nasim-code__input"
                data-slot="input"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                autoFocus={autoFocus}
                // A pasted code is the code: added to the digits of a wrong one it was cut to those.
                onPaste={(event) => {
                  const pasted = toLatinDigits(
                    event.clipboardData.getData('text'),
                  ).replace(/\D/g, '');
                  if (!pasted || isReadOnly) return;
                  event.preventDefault();
                  take(pasted);
                }}
                // Typing goes on at the end, as the cells show it; a caret moved into the middle of
                // invisible text would put a digit where the person cannot see it. The whole code
                // selected stands, so typing over it replaces it.
                onSelect={(event) => {
                  const box = event.currentTarget;
                  const end = box.value.length;
                  if (box.selectionStart === 0 && box.selectionEnd === end)
                    return;
                  if (box.selectionStart !== end || box.selectionEnd !== end)
                    box.setSelectionRange(end, end);
                }}
              />
            </Cells>
            {description ? <Description>{description}</Description> : null}
            <FieldMessage message={field.errorMessage} />
          </HeroTextField>
        );
      }}
    </WithBinding>
  );
}

// The code as one cell per digit, the input lying over them (tokens.css `.nasim-code`). The cells are
// for the eye: a screen reader, a paste and the SMS offer meet the one input.
function Cells({
  code,
  length,
  children,
}: {
  code: string;
  length: number;
  children: ReactNode;
}) {
  const active = Math.min(code.length, length - 1);
  return (
    <div className="nasim-code">
      {Array.from({ length }, (_, index) => (
        <span
          // A cell is a position, never reordered.
          key={index}
          aria-hidden
          className="nasim-code__cell"
          data-active={index === active || undefined}
        >
          {code[index] ? toPersianDigits(code[index]) : null}
        </span>
      ))}
      {children}
    </div>
  );
}
