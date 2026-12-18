'use client';

import { type ReactNode, type RefObject, useEffect, useState } from 'react';
import { Notice } from '../composites/Notice';
import { errorsKey, focusPart, type ServerErrors } from './binding';

/**
 * Which answer from the server the errors are, as a string ('' for none). The README's own pattern
 * passes a new but equal object on every render (a selector over a query's error): that is the same
 * answer. A different content is a new answer, and so is the same content again after a submit (the
 * server refused the corrected value too).
 */
export function useServerAnswer(errors: ServerErrors | undefined) {
  const [last, setLast] = useState(() => ({
    errors,
    content: errorsKey(errors),
    round: 0,
  }));
  const [submitted, setSubmitted] = useState(false);
  let current = last;
  if (errors !== last.errors) {
    const content = errorsKey(errors);
    const isNew = Boolean(content) && (content !== last.content || submitted);
    current = { errors, content, round: isNew ? last.round + 1 : last.round };
    setLast(current);
    if (isNew) setSubmitted(false);
  }
  return {
    answer: current.content ? `${current.round}:${current.content}` : '',
    onSubmit: () => setSubmitted(true),
  };
}

/**
 * After the server answers with errors: focus the first field it marked, so the person lands on it and
 * a screen reader reads its message with it. A form-level message alone is announced as an alert and
 * leaves focus where the person pressed.
 */
export function useFocusOnServerErrors(
  form: RefObject<HTMLFormElement | null>,
  answer: string,
) {
  useEffect(() => {
    if (!answer) return;
    const invalid = form.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"], [data-invalid="true"]',
    );
    if (invalid) focusPart(invalid).focus();
  }, [form, answer]);
}

/** The one message that belongs to no field («the service is unavailable»), above the fields. */
export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <Notice tone="danger" role="alert">
      {children}
    </Notice>
  );
}
