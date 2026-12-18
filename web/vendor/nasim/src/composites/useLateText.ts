'use client';

import { useEffect, useState } from 'react';

/**
 * The words for a live region, held back until the region is in the page: many screen readers do not
 * read a region that is inserted with its message already in it, only a change to one that was there.
 */
export function useLateText(text: string): string {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? text : '';
}
