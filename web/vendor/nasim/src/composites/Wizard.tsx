'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { tv } from 'tailwind-variants';
import { BackIcon } from '../icons';
import { Button } from '../primitives';
import { useRegisterOverlay, useStalled } from '../providers/overlays';
import { t } from '../strings';
import { Stepper } from './Stepper';

const wizard = tv({
  slots: {
    root: 'flex flex-col gap-5',
    body: 'min-w-0 outline-none',
    // At the bottom of the flow, where a thumb is: Back small at the start, the way on filling the rest on a
    // phone and as wide as its words from sm up, at the end.
    footer: 'flex items-center gap-2 pt-1',
    back: 'shrink-0',
    next: 'flex-1 sm:ms-auto sm:flex-none sm:min-w-40',
  },
});

export type WizardStep = {
  /** The step's name, shown by the Stepper («روش پرداخت»). */
  title: string;
  /** The step's body. */
  content: ReactNode;
  /**
   * Checked before moving on (a form's `trigger()`): false keeps the person on the step, where its
   * fields show why. May be async; the button is busy meanwhile.
   */
  validate?: () => boolean | Promise<boolean>;
};

type WizardProps = {
  steps: readonly WizardStep[];
  /** The step on screen, from 0, when the screen holds it (in the address, say). Leave out to let the part. */
  step?: number;
  /** Told every move, back or on; required with `step`. */
  onStepChange?: (step: number) => void;
  /** The last step's button: validates it, then runs this; the button is busy until it settles. */
  onFinish: () => void | Promise<void>;
  /** On the first step, a Back button that leaves the flow (closes the sheet). Without it there is none. */
  onCancel?: () => void;
  /** Defaults to «ادامه». */
  nextLabel?: string;
  /** Defaults to «تأیید و پایان»: name what the last press does («پرداخت ۴۵۰٬۰۰۰ تومان»). */
  finishLabel?: string;
  /** Defaults to «مرحلهٔ قبل»; on the first step with `onCancel`, «انصراف». */
  backLabel?: string;
  className?: string;
};

// A flow of a few steps: the Stepper above, one step's body, Back and the way on below. The step can be
// the screen's or the part's own. A step is left forward only once it validates; the host's Back (Telegram,
// Android) goes one step back before it closes the layer the flow sits in, since the flow registers itself
// as a layer while it is past its first step.
export function Wizard({
  steps,
  step: controlled,
  onStepChange,
  onFinish,
  onCancel,
  nextLabel = t.wizard.next,
  finishLabel = t.wizard.finish,
  backLabel,
  className,
}: WizardProps) {
  const [own, setOwn] = useState(0);
  const current = Math.min(Math.max(controlled ?? own, 0), steps.length - 1);
  const [isPending, setPending] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const slots = wizard();
  const isLast = current === steps.length - 1;
  const active = steps[current];

  const go = (next: number) => {
    moved.current = true;
    if (controlled === undefined) setOwn(next);
    onStepChange?.(next);
  };
  const back = () => {
    if (current > 0) go(current - 1);
  };
  // Registered while busy too, and deaf then: a Back with no layer would fall through to the router or
  // close the sheet the flow sits in, leaving the page in the middle of a payment. A request that never
  // settles must not trap the person: once it has stalled the flow is no layer, as a busy dialog's
  // close works again, and Back goes to what is under it.
  const isStalled = useStalled(isPending);
  useRegisterOverlay((current > 0 || isPending) && !isStalled, () => {
    if (!isPending) back();
  });

  // A new step is news: the keyboard and a screen reader land on its body, not on a button that moved.
  useEffect(() => {
    if (moved.current) bodyRef.current?.focus({ preventScroll: true });
  }, [current]);

  // A refused step is read out where it failed: the focus goes to its first invalid field once the field
  // has drawn its message (web.dev, accessible error announcement), or to the step itself.
  const refuse = () =>
    setTimeout(() => {
      const body = bodyRef.current;
      // `:invalid` alone also matches the form or fieldset around an invalid field, and comes first.
      const invalid = body?.querySelector<HTMLElement>(
        '[aria-invalid="true"], :is(input, select, textarea):invalid',
      );
      invalid?.focus();
      // A radio group is marked invalid and takes no focus: its first control does.
      if (invalid && !invalid.contains(document.activeElement))
        invalid
          .querySelector<HTMLElement>(
            'input:not([disabled], [type="hidden"]), button:not([disabled]), [tabindex]',
          )
          ?.focus();
      if (!body?.contains(document.activeElement)) body?.focus();
    });

  const forward = async () => {
    setPending(true);
    let validating = true;
    try {
      if (active?.validate && !(await active.validate())) {
        refuse();
        return;
      }
      validating = false;
      if (isLast) await onFinish();
      else go(current + 1);
    } catch {
      // The screen reports its own failure (a refused payment): the wizard only stops spinning and
      // stays on the step, and a rejected `mutateAsync` is not left unhandled. A check that threw is a
      // refusal too.
      if (validating) refuse();
    } finally {
      setPending(false);
    }
  };

  const showBack = current > 0 || onCancel;
  return (
    <div className={slots.root({ className })}>
      <Stepper steps={steps.map((item) => item.title)} current={current} />
      <div
        ref={bodyRef}
        tabIndex={-1}
        role="group"
        aria-label={active?.title}
        className={slots.body()}
      >
        {active?.content}
      </div>
      <div className={slots.footer()}>
        {showBack ? (
          <Button
            size="lg"
            variant="secondary"
            className={slots.back()}
            isDisabled={isPending}
            onPress={current > 0 ? back : onCancel}
          >
            {current > 0 ? (
              <BackIcon aria-hidden className="rtl:rotate-180" />
            ) : null}
            {current > 0
              ? (backLabel ?? t.wizard.back)
              : (backLabel ?? t.common.cancel)}
          </Button>
        ) : null}
        <Button
          size="lg"
          className={slots.next()}
          isPending={isPending}
          onPress={forward}
        >
          {isLast ? finishLabel : nextLabel}
        </Button>
      </div>
    </div>
  );
}
