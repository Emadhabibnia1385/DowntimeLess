'use client';

import { Form } from '@heroui/react';
import { type ReactNode, useId, useRef, useState } from 'react';
import { Button, Spinner } from '../primitives';
import { useStalled } from '../providers/overlays';
import { t } from '../strings';
import { ConfirmDialog } from './ConfirmDialog';
import { Modal, type ModalProps } from './Modal';

/** `false`, or a promise of it, keeps the dialog open (a step to confirm); a throw or a rejection too. */
type SubmitResult = unknown;

type Shared = Pick<
  ModalProps,
  | 'isOpen'
  | 'onOpenChange'
  | 'title'
  | 'description'
  | 'size'
  | 'presentation'
  | 'className'
  | 'closeLabel'
> & {
  /** The fields. */
  children: ReactNode;
  /** Names the submit («ذخیره تغییرات»). */
  submitLabel: string;
  cancelLabel?: string;
  /** `"danger"` tints the submit. */
  tone?: 'default' | 'danger';
  /**
   * Something was typed that a close would throw away: Escape, the backdrop, Back, the close button and
   * the cancel then ask before discarding. With `form` it defaults to the form's own `isDirty`.
   */
  isDirty?: boolean;
  discardTitle?: string;
  discardDescription?: string;
  discardLabel?: string;
  keepEditingLabel?: string;
};

/**
 * What FormDialog needs of a React Hook Form form (`useForm`'s return fits). Typed by shape, so a
 * dialog of controlled fields never loads the form library.
 */
type FormLike<T> = {
  handleSubmit: (onValid: (values: T) => unknown) => () => Promise<void>;
  formState: { isDirty: boolean };
  reset: () => void;
};

type FormDialogProps<T> = Shared &
  (
    | {
        /**
         * Fields bound by `name`, inside `FormFields`: validated before `onSubmit` runs, the first invalid
         * one focused, and the form's own `isDirty` used.
         */
        form: FormLike<T>;
        onSubmit: (values: T) => SubmitResult;
      }
    | {
        /** Controlled fields: validate inside `onSubmit` and return `false` to stay open. */
        form?: undefined;
        onSubmit: () => SubmitResult;
      }
  );

// A dialog that holds a form. Submit shows its pending state and takes no second press; the dialog closes
// when the submit resolves and stays open when it resolves to `false`, throws or rejects. A close while
// the form is dirty asks first, so a press beside a long form on a phone loses nothing.
export function FormDialog<T>(props: FormDialogProps<T>) {
  const {
    isOpen,
    onOpenChange,
    children,
    submitLabel,
    cancelLabel = t.common.cancel,
    tone = 'default',
    form,
    onSubmit,
    isDirty,
    discardTitle = t.formDialog.discardTitle,
    discardDescription = t.formDialog.discardDescription,
    discardLabel = t.formDialog.discard,
    keepEditingLabel = t.formDialog.keepEditing,
    ...modal
  } = props;
  const id = useId();
  const running = useRef(false);
  // Each submit is a run; a close ends the dialog's interest in it, so a run that settles after the
  // dialog closed (the 10 second way out) acts on nothing: not on a dialog reopened since.
  const run = useRef(0);
  const [pending, setPending] = useState(false);
  const [asking, setAsking] = useState(false);
  // past BUSY_ESCAPE_MS the cancel is a way out again, as the close button and Back are
  const stalled = useStalled(pending);
  const dirty = isDirty ?? form?.formState.isDirty ?? false;

  const abandon = () => {
    run.current += 1;
    running.current = false;
    setPending(false);
  };

  const discard = () => {
    setAsking(false);
    abandon();
    form?.reset();
    onOpenChange(false);
  };

  async function submit() {
    if (running.current) return;
    running.current = true;
    const mine = ++run.current;
    setPending(true);
    try {
      let result: unknown;
      if (form) {
        let valid = false;
        await form.handleSubmit(async (values) => {
          valid = true;
          result = await (onSubmit as (values: T) => SubmitResult)(values);
        })();
        if (!valid) return;
      } else {
        result = await (onSubmit as () => SubmitResult)();
      }
      if (mine === run.current && result !== false) onOpenChange(false);
    } catch {
      // The caller reports its failure inside the dialog; it stays open with what was typed.
    } finally {
      if (mine === run.current) {
        running.current = false;
        setPending(false);
      }
    }
  }

  return (
    <Modal
      {...modal}
      isOpen={isOpen}
      isBusy={pending}
      onOpenChange={(next) => {
        if (!next && dirty) setAsking(true);
        else {
          if (!next) abandon();
          onOpenChange(next);
        }
      }}
      footer={
        <>
          <Button
            slot="close"
            variant="tertiary"
            isDisabled={pending && !stalled}
          >
            {/* the request goes on after a close: the button does not say it cancels anything */}
            {pending && stalled ? t.common.close : cancelLabel}
          </Button>
          <Button
            type="submit"
            form={id}
            variant={tone === 'danger' ? 'danger' : 'primary'}
            isPending={pending}
          >
            {({ isPending: showSpinner }) => (
              <>
                {showSpinner ? <Spinner color="current" size="sm" /> : null}
                {submitLabel}
              </>
            )}
          </Button>
        </>
      }
    >
      <Form
        id={id}
        validationBehavior="aria"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {children}
      </Form>
      <ConfirmDialog
        isOpen={asking}
        onOpenChange={setAsking}
        tone="danger"
        title={discardTitle}
        description={discardDescription}
        confirmLabel={discardLabel}
        cancelLabel={keepEditingLabel}
        onConfirm={discard}
      />
    </Modal>
  );
}
