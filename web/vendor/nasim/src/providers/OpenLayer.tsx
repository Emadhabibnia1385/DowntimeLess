'use client';

import { use } from 'react';
import { OverlayTriggerStateContext } from 'react-aria-components';
import { useRegisterOverlay } from './overlays';

/**
 * Put inside a React Aria trigger (a menu, a select, a popover, a date picker): while its popover is open
 * it is the top layer, so the host's Back closes the menu instead of leaving the page under it.
 */
export function OpenLayer() {
  const state = use(OverlayTriggerStateContext);
  useRegisterOverlay(state?.isOpen ?? false, () => state?.close());
  return null;
}
