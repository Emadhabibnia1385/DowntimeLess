'use client';

import { type ReactNode, useState } from 'react';
import { DangerIcon } from '../icons';
import { Button } from '../primitives';
import { formatNumber, t } from '../strings';
import { ConfirmDialog } from './ConfirmDialog';
import { DecisionBar } from './DecisionBar';
import { SubmitButton } from './SubmitButton';

type SaveBarProps = {
  /** Something is unsaved, a save runs, or the last one failed: the bar shows. */
  isOpen: boolean;
  /** How many values changed, for «۲ تغییر ذخیره‌نشده»; undefined says «تغییرات ذخیره‌نشده». */
  changes?: number;
  /** The server's answer to the last save, instead of the count. */
  error?: ReactNode;
  isPending: boolean;
  onDiscard: () => void;
  /** Ask before discarding (a long form); a few visible values need no question. */
  confirmDiscard?: boolean;
  saveLabel?: string;
  discardLabel?: string;
};

// The bar under a form with unsaved values: what changed, discard, and a submit of the form it is in.
export function SaveBar({
  isOpen,
  changes,
  error,
  isPending,
  onDiscard,
  confirmDiscard,
  saveLabel = t.saveBar.save,
  discardLabel = t.saveBar.discard,
}: SaveBarProps) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <DecisionBar
        isOpen={isOpen}
        label={saveLabel}
        summary={
          error ? (
            <span
              role="alert"
              className="flex min-w-0 items-start gap-1.5 text-danger"
            >
              <DangerIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0">{error}</span>
            </span>
          ) : (
            <span className="flex items-center gap-2 font-medium">
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full bg-warning"
              />
              {changes
                ? t.saveBar.changes(formatNumber(changes))
                : t.saveBar.unsaved}
            </span>
          )
        }
      >
        <Button
          size="md"
          variant="tertiary"
          className="pointer-coarse:h-11"
          isDisabled={isPending}
          onPress={() => (confirmDiscard ? setAsking(true) : onDiscard())}
        >
          {discardLabel}
        </Button>
        <SubmitButton className="pointer-coarse:h-11" isPending={isPending}>
          {saveLabel}
        </SubmitButton>
      </DecisionBar>
      {confirmDiscard ? (
        <ConfirmDialog
          isOpen={asking}
          onOpenChange={setAsking}
          tone="danger"
          title={t.formDialog.discardTitle}
          description={t.formDialog.discardDescription}
          confirmLabel={t.formDialog.discard}
          cancelLabel={t.formDialog.keepEditing}
          onConfirm={() => {
            setAsking(false);
            onDiscard();
          }}
        />
      ) : null}
    </>
  );
}
