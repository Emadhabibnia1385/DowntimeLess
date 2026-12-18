'use client';

import { Tabs as HeroTabs } from '@heroui/react';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { t } from '../strings';
import { revealInStrip } from './NavTabs';

type TabItem = {
  id: string;
  label: ReactNode;
  /** The panel of this tab; leave it out when the page shows what the tab selects (route tabs). */
  content?: ReactNode;
  isDisabled?: boolean;
};

type TabsProps = {
  /** Names the tab list. */
  label: string;
  items: TabItem[];
  /** Controlled: the id of the selected tab. */
  selectedKey?: string;
  defaultSelectedKey?: string;
  onSelectionChange?: (id: string) => void;
  /** The panels line up with what is above the tabs: no padding at their sides. */
  isFlush?: boolean;
  /** Every label stays on one line; a long list scrolls instead of wrapping its words. */
  isSingleLine?: boolean;
  className?: string;
};

// HeroUI words the buttons that scroll a long tab list in English; they are set here in Persian. Its
// "left" button is the one at the start, which right to left scrolls toward the right.
const SCROLL_LABELS: Record<string, string> = {
  'Scroll tabs left': t.tabs.scrollStart,
  'Scroll tabs right': t.tabs.scrollEnd,
  'Scroll tabs up': t.tabs.scrollUp,
  'Scroll tabs down': t.tabs.scrollDown,
};
const SCROLL_LABELS_RTL: Record<string, string> = {
  ...SCROLL_LABELS,
  'Scroll tabs left': t.tabs.scrollEnd,
  'Scroll tabs right': t.tabs.scrollStart,
};

// The selected tab in view, scrolling only the row: on the first draw and after each choice.
function revealSelected(root: HTMLElement | null) {
  revealInStrip(
    root?.querySelector<HTMLElement>('.tabs__list-container__scroller'),
    root?.querySelector('[role="tab"][aria-selected="true"]'),
  );
}

// Tabs on React Aria: arrow keys follow the reading direction (right to left in Persian).
export function Tabs({
  label,
  items,
  selectedKey,
  defaultSelectedKey,
  onSelectionChange,
  isFlush = false,
  isSingleLine = false,
  className,
}: TabsProps) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = root.current;
    const labels =
      box && getComputedStyle(box).direction === 'rtl'
        ? SCROLL_LABELS_RTL
        : SCROLL_LABELS;
    for (const button of box?.querySelectorAll<HTMLElement>(
      'button[aria-label^="Scroll tabs"]',
    ) ?? []) {
      const persian = labels[button.getAttribute('aria-label') ?? ''];
      if (persian) button.setAttribute('aria-label', persian);
    }
  });
  // A frame later: React Aria draws the tabs after its first pass.
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => revealSelected(root.current));
    return () => cancelAnimationFrame(frame);
  }, [selectedKey]);
  return (
    <HeroTabs
      ref={root}
      className={className}
      selectedKey={selectedKey}
      defaultSelectedKey={defaultSelectedKey}
      onSelectionChange={(key) => {
        requestAnimationFrame(() => revealSelected(root.current));
        onSelectionChange?.(String(key));
      }}
    >
      <HeroTabs.ListContainer>
        <HeroTabs.List aria-label={label}>
          {items.map((item) => (
            <HeroTabs.Tab
              key={item.id}
              id={item.id}
              isDisabled={item.isDisabled}
              className={isSingleLine ? 'whitespace-nowrap' : undefined}
            >
              {item.label}
              <HeroTabs.Indicator />
            </HeroTabs.Tab>
          ))}
        </HeroTabs.List>
      </HeroTabs.ListContainer>
      {items.map((item) =>
        item.content === undefined ? (
          // A selected tab points at its panel (aria-controls): an empty hidden one keeps that valid.
          <HeroTabs.Panel key={item.id} id={item.id} className="hidden">
            {null}
          </HeroTabs.Panel>
        ) : (
          <HeroTabs.Panel
            key={item.id}
            id={item.id}
            className={isFlush ? 'px-0 pt-4' : 'pt-4'}
          >
            {item.content}
          </HeroTabs.Panel>
        ),
      )}
    </HeroTabs>
  );
}
