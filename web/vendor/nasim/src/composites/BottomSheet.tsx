'use client';

import type { ReactNode } from 'react';
import { t } from '../strings';
import { Overlay } from './Overlay';

export { SETTLE_MS } from './Overlay';

type BottomSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: ReactNode;
  /** Under the title; the sheet is described by it. */
  description?: ReactNode;
  children: ReactNode;
  /** Action buttons; the sheet closes on Escape, backdrop tap, drag down or the close button. */
  footer?: ReactNode;
  /** `false` for a flow that moves money: the backdrop, a drag and Escape close nothing; its close button and Back do. */
  isDismissable?: boolean;
  /** A request is running: nothing closes the sheet, not Back, not Escape, not its close button. */
  isBusy?: boolean;
  /** Names the close button; defaults to «بستن». */
  closeLabel?: string;
  className?: string;
};

export function BottomSheet({
  closeLabel = t.common.close,
  ...props
}: BottomSheetProps) {
  return (
    <Overlay
      {...props}
      closeLabel={closeLabel}
      placement="bottom"
      footerLayout="stacked"
    />
  );
}
