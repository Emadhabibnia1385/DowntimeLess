'use client';

import { AlertDialog } from '@heroui/react';
import { type ReactNode, type RefObject, useId, useRef, useState } from 'react';
import { tv } from 'tailwind-variants';
import { TextAreaField } from '../forms/TextAreaField';
import { TextField } from '../forms/TextField';
import { DangerIcon } from '../icons';
import { Button, Spinner } from '../primitives';
import { LayerDepth, useLayer } from '../providers/overlays';
import { formatNumber, t } from '../strings';
import { overlay } from './Overlay';
import { samePhrase } from './phrase';

// The phone shape every Nasim dialog shares (Overlay.tsx): a sheet along the bottom edge under 640px
// with the buttons across its width, the action last; a centred card from sm up (audit O7).
const frame = overlay({ placement: 'responsive' });

const confirmDialog = tv({
  slots: {
    dialog: 'sm:max-w-sm',
    body: 'flex flex-col gap-4',
    impact:
      'flex items-start gap-2 rounded-xl bg-danger-soft p-3 text-sm text-danger-soft-foreground text-pretty',
  },
  variants: {
    // A reason, a typed phrase or a list of losses needs the room of a wider dialog.
    isWide: { true: { dialog: 'sm:max-w-md' } },
  },
});

type ConfirmDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  /** What happens, what it affects, and whether it can be undone. */
  description?: ReactNode;
  /** The same as `description`, for a body of several paragraphs. */
  children?: ReactNode;
  /** What will be lost, in the screen's words («۱۲ کاربر فعال قطع می‌شوند»): a warning under the text. */
  impact?: ReactNode;
  /** Name the action («حذف سرویس»), not just «تأیید». */
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for destructive or irreversible actions. */
  tone?: 'default' | 'danger';
  /**
   * Runs the action with the reason as written (trimmed; `""` without a reason field). May return a
   * promise: the dialog waits, then closes; on a rejection or a throw it stays open (report it).
   */
  onConfirm: (reason: string) => void | Promise<unknown>;
  /**
   * The owner knows when the action is running (a mutation's `isPending`): the dialog then only shows
   * it, does not wait for `onConfirm` and does not close itself; close it when the action succeeds.
   */
  isPending?: boolean;
  /** The action is not yet allowed (a box still to tick): the confirm button is drawn disabled. */
  isConfirmDisabled?: boolean;
  /** A reason field: `"required"` keeps the confirm disabled until it is written. */
  reason?: 'optional' | 'required';
  /** Names the reason field; defaults to «دلیل». */
  reasonLabel?: string;
  /** How many characters a required reason needs at least. Default 1. */
  reasonMinLength?: number;
  /** A phrase the person types before the action is allowed (the store's name), for what cannot be undone. */
  confirmText?: string;
  /** Names the phrase field; defaults to «برای تأیید، «…» را بنویسید». */
  confirmTextLabel?: string;
};

// An alert dialog for destructive or money-moving actions. Its fields live inside the dialog, which React
// Aria unmounts when it closes, so a reason or a typed phrase is never there the next time it opens.
export function ConfirmDialog({
  isOpen,
  onOpenChange,
  isPending,
  confirmText,
  reason,
  impact,
  ...props
}: ConfirmDialogProps) {
  const [running, setRunning] = useState(false);
  const [typed, setTyped] = useState(false);
  // Each confirm is a run; a close ends the dialog's interest in it, so a run that settles after the
  // dialog closed (the 10 second way out) closes nothing, least of all a dialog reopened since.
  const run = useRef(0);
  const owned = isPending !== undefined;
  const pending = owned ? isPending : running;
  const describedId = useId();
  const {
    depth,
    rules,
    overlay: layer,
  } = useLayer({
    isOpen,
    onOpenChange: (next) => {
      if (!next) {
        setTyped(false);
        run.current += 1;
        setRunning(false);
      }
      onOpenChange(next);
    },
    // Written words are not thrown away by a stray press outside; Escape and Cancel still close.
    isDismissable: true,
    isBusy: pending,
  });
  const slots = confirmDialog({
    isWide: Boolean(reason || confirmText || impact),
  });
  return (
    <AlertDialog.Backdrop
      {...layer}
      isDismissable={layer.isDismissable && !typed}
    >
      <AlertDialog.Container placement="auto" className={frame.container()}>
        <AlertDialog.Dialog
          className={slots.dialog({ className: frame.dialog() })}
          // the alert dialog is described by what it says will happen, read when it opens
          aria-describedby={
            props.description || props.children || impact
              ? describedId
              : undefined
          }
        >
          <LayerDepth value={depth}>
            <ConfirmContent
              {...props}
              impact={impact}
              reason={reason}
              confirmText={confirmText}
              pending={pending}
              canCancel={!pending || rules.button}
              describedId={describedId}
              owned={owned}
              run={run}
              onTyped={setTyped}
              onRunning={setRunning}
              onDone={() => {
                setTyped(false);
                onOpenChange(false);
              }}
            />
          </LayerDepth>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}

type ContentProps = Omit<
  ConfirmDialogProps,
  'isOpen' | 'onOpenChange' | 'isPending'
> & {
  pending: boolean;
  /** Busy past BUSY_ESCAPE_MS, the cancel is a way out again. */
  canCancel: boolean;
  describedId: string;
  owned: boolean;
  run: RefObject<number>;
  onTyped: (typed: boolean) => void;
  onRunning: (running: boolean) => void;
  onDone: () => void;
};

function ConfirmContent({
  title,
  description,
  children,
  impact,
  confirmLabel = t.common.confirm,
  cancelLabel = t.common.cancel,
  tone = 'default',
  onConfirm,
  isConfirmDisabled,
  reason,
  reasonLabel,
  reasonMinLength = 1,
  confirmText,
  confirmTextLabel,
  pending,
  canCancel,
  describedId,
  owned,
  run,
  onTyped,
  onRunning,
  onDone,
}: ContentProps) {
  const [why, setWhy] = useState('');
  // A short reason says so once the person leaves the field, not while they are still typing (audit O10).
  const [left, setLeft] = useState(false);
  const [phrase, setPhrase] = useState('');
  const slots = confirmDialog();
  const written = why.trim();
  const reasonMissing =
    reason === 'required' && written.length < Math.max(1, reasonMinLength);
  const phraseMissing =
    confirmText !== undefined && !samePhrase(phrase, confirmText);
  const blocked = Boolean(isConfirmDisabled) || reasonMissing || phraseMissing;

  async function confirm() {
    if (blocked) return;
    if (owned) {
      // The owner reports a failure of its own action, a throw included; this only starts it.
      try {
        await onConfirm(written);
      } catch {
        // reported by the owner
      }
      return;
    }
    const mine = ++run.current;
    onRunning(true);
    try {
      await onConfirm(written);
      if (mine === run.current) onDone();
    } catch {
      // The caller reports its failure (a toast, onError); the dialog stays open for a retry.
    } finally {
      if (mine === run.current) onRunning(false);
    }
  }

  // the dialog holds text while either field does, not only the one changed last
  const writeWhy = (value: string) => {
    setWhy(value);
    onTyped(value !== '' || phrase !== '');
  };
  const writePhrase = (value: string) => {
    setPhrase(value);
    onTyped(value !== '' || why !== '');
  };

  const hasBody = Boolean(
    description || children || impact || reason || confirmText !== undefined,
  );
  return (
    <>
      <AlertDialog.Header>
        <AlertDialog.Icon status={tone === 'danger' ? 'danger' : 'accent'} />
        <AlertDialog.Heading>{title}</AlertDialog.Heading>
      </AlertDialog.Header>
      {hasBody ? (
        <AlertDialog.Body className={slots.body()}>
          {description || children || impact ? (
            <div id={describedId} className={slots.body()}>
              {description ? (
                <div className="text-pretty">{description}</div>
              ) : null}
              {children}
              {impact ? (
                <div className={slots.impact()}>
                  <DangerIcon aria-hidden className="mt-0.5 shrink-0" />
                  <div className="min-w-0">{impact}</div>
                </div>
              ) : null}
            </div>
          ) : null}
          {reason ? (
            <TextAreaField
              label={
                reasonLabel ??
                (reason === 'required'
                  ? t.confirm.reason
                  : t.confirm.reasonOptional)
              }
              description={
                reason === 'required' && reasonMinLength > 1
                  ? t.confirm.reasonAtLeast(formatNumber(reasonMinLength))
                  : undefined
              }
              isRequired={reason === 'required'}
              isDisabled={pending}
              onBlur={() => setLeft(true)}
              errorMessage={
                left && reasonMissing
                  ? reasonMinLength > 1
                    ? t.validation.tooShort(formatNumber(reasonMinLength))
                    : t.validation.required
                  : null
              }
              // focus starts in the field the action waits for, never on the action
              autoFocus
              rows={3}
              maxLength={500}
              value={why}
              onChange={writeWhy}
            />
          ) : null}
          {confirmText !== undefined ? (
            <TextField
              label={confirmTextLabel ?? t.confirm.typeToConfirm(confirmText)}
              isRequired
              isDisabled={pending}
              autoFocus={!reason}
              autoComplete="off"
              spellCheck="false"
              value={phrase}
              onChange={writePhrase}
            />
          ) : null}
        </AlertDialog.Body>
      ) : null}
      <AlertDialog.Footer className={frame.footer()}>
        {/* Without a field, focus starts on the cancel, the least destructive control (APG alert dialog). */}
        <Button
          slot="close"
          size="lg"
          variant="tertiary"
          autoFocus={!reason && confirmText === undefined}
          isDisabled={!canCancel}
        >
          {/* the action goes on after a close: past 10 seconds the button does not say it cancels */}
          {pending && canCancel ? t.common.close : cancelLabel}
        </Button>
        <Button
          size="lg"
          variant={tone === 'danger' ? 'danger' : 'primary'}
          isPending={pending}
          isDisabled={blocked}
          onPress={confirm}
        >
          {({ isPending: showSpinner }) => (
            <>
              {showSpinner ? <Spinner color="current" size="sm" /> : null}
              {confirmLabel}
            </>
          )}
        </Button>
      </AlertDialog.Footer>
    </>
  );
}
