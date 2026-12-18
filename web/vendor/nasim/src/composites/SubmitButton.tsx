'use client';

import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { useSubmitting } from '../forms/submitting';
import { Button, type ButtonProps, Spinner } from '../primitives';

type SubmitButtonProps = Omit<ButtonProps, 'children' | 'type'> & {
  children: ReactNode;
};

// The form's submit button: in FormRoot or ActionForm it spins while the form is pending and cannot
// submit twice. It is disabled while it runs, not React Aria's `isPending`: that announces the button by
// its own id, and a form that closes or is replaced on success leaves the announcement pointing at a
// removed element for a few seconds (axe: role-img-alt).
// Full width on a phone, where it sits under a column of fields; from `sm` up a wide bar is a slab
// next to 40px fields. `fullWidth` (true) keeps it full at every size, `false` is auto everywhere.
export function SubmitButton({
  children,
  isPending,
  isDisabled,
  fullWidth,
  className,
  ...props
}: SubmitButtonProps) {
  const submitting = useSubmitting();
  const pending = isPending ?? submitting;
  const button = useRef<HTMLButtonElement>(null);
  const hadFocus = useRef(false);
  // A disabled button drops the focus to the page; it comes back when the button is enabled again, so a
  // keyboard or screen reader user is where they pressed.
  useLayoutEffect(() => {
    const element = button.current;
    if (pending) {
      hadFocus.current = document.activeElement === element;
      return;
    }
    if (hadFocus.current && document.activeElement === document.body)
      element?.focus();
    hadFocus.current = false;
  }, [pending]);
  return (
    <Button
      ref={button}
      type="submit"
      size="md"
      fullWidth={fullWidth}
      className={[
        // HeroUI's `md` is 40px: under a finger the form's main action keeps the 44px floor.
        'pointer-coarse:min-h-11',
        fullWidth === undefined ? 'w-full sm:w-auto sm:self-start' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
      isDisabled={isDisabled || pending}
    >
      {pending ? (
        <Spinner color="current" size="sm" aria-hidden="true" />
      ) : null}
      {children}
    </Button>
  );
}
