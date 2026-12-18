'use client';

import type { ReactNode } from 'react';
import { t } from '../strings';
import { Overlay } from './Overlay';

export type ModalProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: ReactNode;
  /** One or two sentences under the title; the dialog is described by it. */
  description?: ReactNode;
  children: ReactNode;
  /** Action buttons: the cancel first, the main action last. It stays in view under the body. */
  footer?: ReactNode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /**
   * `"responsive"` (default): a centred dialog from 640px up, a sheet along the bottom edge below it.
   * `"dialog"` keeps it centred on every screen (a short message, a picture).
   */
  presentation?: 'responsive' | 'dialog';
  /** `false` for input a stray press must not lose: the backdrop and Escape close nothing; Back still does. */
  isDismissable?: boolean;
  /** A request is running: nothing closes it, not even its close button, until it is over. */
  isBusy?: boolean;
  /** Names the close button; defaults to «بستن پنجره». */
  closeLabel?: string;
  className?: string;
};

// A dialog for a form or a detail. Focus is trapped and restored by React Aria; the host's Back button
// closes it as the top layer.
export function Modal({
  presentation = 'responsive',
  // Named apart from the «بستن» a footer often has: two buttons of one name cannot be told apart.
  closeLabel = t.common.closeDialog,
  ...props
}: ModalProps) {
  return (
    <Overlay
      {...props}
      closeLabel={closeLabel}
      placement={presentation === 'dialog' ? 'center' : 'responsive'}
    />
  );
}
