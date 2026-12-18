'use client';

import type { ReactNode } from 'react';
import { useSyncExternalStore } from 'react';
import { tv } from 'tailwind-variants';
import { t } from '../strings';
import { Overlay } from './Overlay';
import { useIsNarrow } from './useIsNarrow';

const sidePanel = tv({
  base: '',
  variants: {
    size: {
      sm: 'w-[26.25rem]',
      md: 'w-[30rem]',
      lg: 'w-[35rem]',
    },
  },
  defaultVariants: { size: 'md' },
});

type SidePanelProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /**
   * Names the panel. A record's own name reads better than its id; an id that must be in it goes in
   * `LtrText`, so a negative or a Latin one keeps its order inside Persian.
   */
  title: ReactNode;
  /** Under the title; the panel is described by it. */
  description?: ReactNode;
  /** The scrolling body. */
  children: ReactNode;
  /** Action buttons: the cancel first, the main action last. It stays in view under the body. */
  footer?: ReactNode;
  /** 420, 480 or 560 px wide from `sm` up; a phone gets the bottom sheet. Default `"md"`. */
  size?: 'sm' | 'md' | 'lg';
  /** `false` for a form with unsaved input: a backdrop press, a drag and Escape close nothing. */
  isDismissable?: boolean;
  /** A request is running: nothing closes the panel until it is over. */
  isBusy?: boolean;
  /** Names the close button; defaults to «بستن». */
  closeLabel?: string;
  className?: string;
};

function documentIsRtl(): boolean {
  const { dir } = document.documentElement;
  if (dir === 'rtl' || dir === 'ltr') return dir === 'rtl';
  return getComputedStyle(document.documentElement).direction === 'rtl';
}

const never = () => () => {};

// A row opens its detail or its edit form here: a drawer from the inline-end edge on a desktop, the
// bottom sheet on a phone. The edge names are physical in HeroUI's Drawer: the inline end is the left of
// a right-to-left page. The server and the first client render say right-to-left, Nasim's own direction.
export function SidePanel({
  size,
  closeLabel = t.common.close,
  ...props
}: SidePanelProps) {
  const narrow = useIsNarrow('sm');
  const rtl = useSyncExternalStore(never, documentIsRtl, () => true);
  return (
    <Overlay
      {...props}
      closeLabel={closeLabel}
      placement={narrow ? 'bottom' : rtl ? 'left' : 'right'}
      footerLayout="row"
      // nasim-panel: tokens.css swaps the slide for a fade under reduced motion
      dialogClassName={`nasim-panel ${narrow ? '' : sidePanel({ size })}`}
    />
  );
}
