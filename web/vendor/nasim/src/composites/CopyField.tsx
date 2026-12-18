'use client';

import { Label, TextField } from '@heroui/react';
import { type ReactNode, useRef } from 'react';
import { CheckIcon, CopyIcon, DangerIcon } from '../icons';
import { Button, TextArea } from '../primitives';
import { t } from '../strings';
import { type CopyState, useClipboardCopy } from './clipboard';

type CopyFieldProps = {
  label: string;
  /** A value to hand over: subscription link, wallet address, card number. */
  value: string;
  /** A value of several lines (a WireGuard profile): shown whole in its own box, copied whole. */
  multiline?: boolean;
  /** Whatever belongs to the value, shown under its field (a QR code, a pager). */
  children?: ReactNode;
  /** Told whether the value reached the clipboard: a dialog that hands over a secret closes only on `true`. */
  onCopy?: (isCopied: boolean) => void;
};

// The last characters stay visible when a long value is cut, as they tell one link from another.
const TAIL = 8;

const Icon = ({ state }: { state: CopyState }) =>
  state === 'done' ? (
    <CheckIcon aria-hidden />
  ) : state === 'failed' ? (
    <DangerIcon aria-hidden />
  ) : (
    <CopyIcon aria-hidden />
  );

// The one live region, there before anything is copied so the first result is heard: «کپی شد» only when
// it was, and on a failure the way out, on screen under the field.
function Result({ state, says }: { state: CopyState; says: boolean }) {
  return (
    <span
      role="status"
      className={
        state === 'failed' ? 'text-sm leading-6 text-danger' : 'sr-only'
      }
    >
      {state === 'done' ? (
        t.common.copied
      ) : state === 'failed' ? (
        // where the control does not say «کپی نشد» itself, the region says it first
        <>
          {says ? null : <strong>{t.common.copyFailed} </strong>}
          {t.common.copyFailedHint}
        </>
      ) : (
        ''
      )}
    </span>
  );
}

// A read-only value in a field that copies on a press anywhere in it. Always left to right. When the
// clipboard refuses, the text is selected so the person can copy it by hand.
export function CopyField({
  label,
  value,
  multiline = false,
  children,
  onCopy,
}: CopyFieldProps) {
  const shown = useRef<HTMLSpanElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const { state, copy } = useClipboardCopy(value, onCopy);
  const press = async () => {
    if (await copy()) return;
    if (multiline) return area.current?.select();
    const range = document.createRange();
    if (shown.current) range.selectNodeContents(shown.current);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  };

  if (multiline) {
    return (
      <div className="flex flex-col gap-2">
        <TextField fullWidth isReadOnly value={value}>
          <div className="flex items-center justify-between gap-2">
            <Label>{label}</Label>
            <Button
              isIconOnly
              size="sm"
              variant="ghost"
              aria-label={t.common.copyOf(label)}
              data-state={state}
              onPress={press}
            >
              <Icon state={state} />
            </Button>
          </div>
          <TextArea
            ref={area}
            fullWidth
            dir="ltr"
            rows={Math.min(10, Math.max(3, value.split('\n').length))}
            className="text-start font-mono text-sm"
            onFocus={(event) => event.currentTarget.select()}
          />
        </TextField>
        <Result state={state} says={false} />
        {children}
      </div>
    );
  }

  const cut = value.length > TAIL * 2 ? value.length - TAIL : value.length;
  // A field as wide as a desktop page put the value a thousand pixels from its «کپی».
  return (
    <div className="flex max-w-xl flex-col gap-2">
      <span aria-hidden className="text-sm font-medium text-muted">
        {label}
      </span>
      <Button
        fullWidth
        variant="secondary"
        className="h-auto min-h-12 justify-between gap-3 px-4 py-2 font-normal"
        // named by its content, «کپی …» then the value once: what a person sees is in its name
        data-state={state}
        onPress={press}
      >
        <span className="sr-only">{t.common.copyOf(label)}</span>
        <span
          ref={shown}
          dir="ltr"
          // on the field's start edge: the right in a right-to-left page, the left in a left-to-right one
          className="nasim-ltr flex min-w-0 flex-1 justify-end font-mono text-sm select-text [button:dir(ltr)_&]:justify-start"
        >
          <span className="truncate">{value.slice(0, cut)}</span>
          <span className="shrink-0">{value.slice(cut)}</span>
        </span>
        <span
          aria-hidden
          className="flex shrink-0 items-center gap-1.5 text-sm font-medium"
        >
          <span className={state === 'failed' ? 'text-danger' : 'text-accent'}>
            <Icon state={state} />
          </span>
          {state === 'done'
            ? t.common.copied
            : state === 'failed'
              ? t.common.copyFailed
              : t.common.copy}
        </span>
      </Button>
      <Result state={state} says />
      {children}
    </div>
  );
}
