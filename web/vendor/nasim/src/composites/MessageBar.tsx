'use client';

import {
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from 'react';
import { SendIcon } from '../icons';
import { Button, Spinner } from '../primitives';

/** The bar while the conversation is open: a text box and its send button. */
export type MessageBarComposingProps = {
  /** Names the text box («پیام شما»); it is also its placeholder. */
  label: string;
  /** The text. */
  value: string;
  /** Called on every change. */
  onValueChange: (value: string) => void;
  /** The send button, or Enter on a desktop. */
  onSubmit: () => void;
  /** Names the send button. */
  sendLabel: string;
  /** There is something to send (words or a file). */
  canSend: boolean;
  /**
   * A send is running: a spinner, and no second send.
   * @default false
   */
  isSending?: boolean;
  /** The text box stops at this length. */
  maxLength?: number;
  /** The attach button, at the start of the row. */
  leading?: ReactNode;
  /** What is attached, above the row. */
  attachment?: ReactNode;
  /** A refusal or a hint, above the row. */
  notice?: ReactNode;
};

/** The bar once the conversation is over, instead of every prop of the open one. */
export type MessageBarClosedProps = {
  /** The conversation is over: the bar says this and offers no field. */
  closedNote: string;
};

// The text box grows with its words up to this many lines, then scrolls.
const MAX_LINES = 5;

// A phone's keyboard has no Shift+Enter: there Enter is the new line and the button sends.
const onTouch = () => window.matchMedia('(pointer: coarse)').matches;

function useAutoGrow(value: string) {
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = 'auto';
    const line = Number.parseFloat(getComputedStyle(element).lineHeight) || 24;
    element.style.height = `${Math.min(element.scrollHeight, line * MAX_LINES)}px`;
  }, [value]);
  return area;
}

function Composing({
  label,
  value,
  onValueChange,
  onSubmit,
  sendLabel,
  canSend,
  isSending = false,
  maxLength,
  leading,
  attachment,
  notice,
}: MessageBarComposingProps) {
  const area = useAutoGrow(value);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      // Safari ends a composition before the Enter that confirms it: only the IME's key code tells.
      event.nativeEvent.keyCode === 229 ||
      onTouch()
    )
      return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend && !isSending) onSubmit();
      }}
    >
      {attachment}
      {notice}
      <div
        data-nasim-field-box
        className="flex items-end gap-1 rounded-3xl border border-(--field-border-rest) bg-field-background p-1.5 focus-within:border-focus"
      >
        {leading}
        <textarea
          ref={area}
          rows={1}
          // An empty box is left to right in Chrome under dir="auto", which put the placeholder on the
          // wrong side of a Persian page (audit O3): it follows the page until there is text to read.
          dir={value ? 'auto' : undefined}
          value={value}
          maxLength={maxLength}
          aria-label={label}
          placeholder={label}
          onChange={(event) => onValueChange(event.currentTarget.value)}
          onKeyDown={onKeyDown}
          className="min-h-10 min-w-0 flex-1 pointer-coarse:min-h-11 resize-none bg-transparent px-2 py-2 leading-6 text-foreground outline-none placeholder:text-muted"
        />
        <Button
          type="submit"
          isIconOnly
          variant="primary"
          // Off, it is a grey disc with a muted arrow: the faded accent was lost on a dark field (audit O3).
          className="size-10 shrink-0 rounded-full data-[disabled=true]:bg-default data-[disabled=true]:text-muted data-[disabled=true]:opacity-100 pointer-coarse:size-11"
          aria-label={sendLabel}
          isDisabled={!canSend}
          isPending={isSending}
        >
          {({ isPending }) =>
            isPending ? <Spinner color="current" size="sm" /> : <SendIcon />
          }
        </Button>
      </div>
    </form>
  );
}

// A chat's compact composer: attach, a growing text box and send in one row. Enter sends on a desktop.
export function MessageBar(
  props: MessageBarComposingProps | MessageBarClosedProps,
) {
  if ('closedNote' in props) {
    return (
      <p
        dir="auto"
        className="rounded-2xl bg-default px-4 py-3 text-sm text-muted text-pretty"
      >
        {props.closedNote}
      </p>
    );
  }
  return <Composing {...props} />;
}
