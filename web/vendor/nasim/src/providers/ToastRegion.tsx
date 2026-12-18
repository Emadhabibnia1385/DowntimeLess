'use client';

import { Toast } from '@heroui/react';
import { useIsNarrow } from '../composites/useIsNarrow';
import * as words from '../strings/toast';
import { Spinner } from '../primitives/Spinner';

// Composed here: HeroUI's toast says "Close" in English; an action calls `toast.close(id)` itself.
export function ToastRegion() {
  // the same breakpoint as the rest of Nasim: at exactly 768px both say desktop
  const isPhone = useIsNarrow('md');
  return (
    // Spread, never stacked under one another: a phone has no hover to fan the stack out, and a failure
    // hidden under the next success was missed (audit O6). Three stay readable; older ones wait.
    <Toast.Provider
      aria-label={words.region}
      placement="bottom"
      isExpanded
      maxVisibleToasts={3}
    >
      {({ toast }) => {
        const {
          title,
          description,
          indicator,
          isLoading,
          variant,
          actionProps,
        } = toast.content ?? {};
        const action = actionProps?.children ? (
          <Toast.ActionButton {...actionProps} />
        ) : null;
        return (
          <Toast toast={toast} variant={variant}>
            {indicator === null ? null : (
              <Toast.Indicator variant={variant}>
                {isLoading ? <Spinner color="current" size="sm" /> : indicator}
              </Toast.Indicator>
            )}
            <Toast.Content>
              {title ? <Toast.Title>{title}</Toast.Title> : null}
              {description ? (
                <Toast.Description>{description}</Toast.Description>
              ) : null}
              {isPhone ? action : null}
            </Toast.Content>
            {isPhone ? null : action}
            <Toast.CloseButton aria-label={words.close} />
          </Toast>
        );
      }}
    </Toast.Provider>
  );
}
