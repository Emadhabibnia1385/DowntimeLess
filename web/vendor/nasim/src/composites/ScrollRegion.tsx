'use client';

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { watchScrollEdges } from './scrollEdges';

type ScrollRegionProps = {
  /** What scrolls («جدول تعرفه»): it names the region once there is something to scroll. */
  label: string;
  className?: string;
  children: ReactNode;
};

// Content wider than the screen scrolls sideways, and only then is it a stop a keyboard can reach
export function ScrollRegion({
  label,
  className,
  children,
}: ScrollRegionProps) {
  const box = useRef<HTMLElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () =>
      setScrolls(element.scrollWidth > element.clientWidth + 1);
    const observer = new ResizeObserver(measure);
    const watch = () => {
      // A skeleton swapped for the table is a new child: it is measured and watched too.
      observer.disconnect();
      observer.observe(element);
      for (const child of element.children) observer.observe(child);
      measure();
    };
    watch();
    const swaps = new MutationObserver(watch);
    swaps.observe(element, { childList: true });
    return () => {
      observer.disconnect();
      swaps.disconnect();
    };
  }, []);
  // A keyboard can scroll only what it can focus, so the stop and the name come with the scrolling
  const stop = scrolls ? { tabIndex: 0, 'aria-label': label } : {};
  // The box around it fades the content on each side that hides more (tokens.css): what is cut says so.
  return (
    <div ref={watchScrollEdges} data-slot="scroll-edges">
      <section
        ref={box}
        {...stop}
        className={`overflow-x-auto ${className ?? ''}`}
      >
        {children}
      </section>
    </div>
  );
}
