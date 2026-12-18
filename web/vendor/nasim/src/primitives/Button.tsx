'use client';

import { Button as HeroButton, type ButtonProps } from '@heroui/react';
import { ProgressBarContext, useSlottedContext } from 'react-aria-components';
import { Spinner } from './Spinner';

// Inside the button, React Aria hands its progress id down: the spinner's name joins the button's, so a
// screen reader hears «در حال بارگذاری» with the label, and an icon-only button keeps its own name too.
function PendingSpinner() {
  const progress = useSlottedContext(ProgressBarContext);
  return <Spinner id={progress?.id} color="current" size="sm" />;
}

// HeroUI's button draws nothing while pending: it only stops taking presses, which looked like a fade
// (audit O4). Words as children get a spinner before them; an icon-only button shows the spinner in
// place of its icon. A render function draws its own pending state and is left alone.
function ButtonRoot({
  isPending,
  isIconOnly,
  children,
  ...props
}: ButtonProps) {
  const draw = isPending && typeof children !== 'function';
  return (
    <HeroButton {...props} isPending={isPending} isIconOnly={isIconOnly}>
      {draw ? (
        <>
          <PendingSpinner />
          {isIconOnly ? null : children}
        </>
      ) : (
        children
      )}
    </HeroButton>
  );
}

export const Button = Object.assign(ButtonRoot, { Root: ButtonRoot });
