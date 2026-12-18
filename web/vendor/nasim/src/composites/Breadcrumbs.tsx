'use client';

import { Breadcrumbs as HeroBreadcrumbs } from '@heroui/react';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { MoreIcon } from '../icons';
import { Button, Dropdown } from '../primitives';
import { t } from '../strings';
import { MenuItems } from './MenuItems';

export type BreadcrumbItem = {
  id: string;
  label: ReactNode;
  /**
   * The step's words when `label` is a node: the menu of folded steps takes text. A trail with a
   * node step that has none wraps instead of folding, so no menu item is ever blank.
   */
  textValue?: string;
  /** Where the step goes; the last step is the current page and needs none. */
  href?: string;
};

type BreadcrumbsProps = {
  /** The trail from the root to the current page; the last one is the current page. */
  items: readonly BreadcrumbItem[];
  /** Names the landmark; defaults to «مسیر صفحه». */
  label?: string;
  className?: string;
};

// The words of a step for the menu of folded steps, which takes text only.
const textOf = ({ label, textValue }: BreadcrumbItem) =>
  textValue ??
  (typeof label === 'string' || typeof label === 'number' ? String(label) : '');

// Whether the whole trail fits on one row of the nav. The width it needs is measured while the trail is
// whole, on one row; folded, only the nav's own width is compared with it, so folding never feeds back
// into the measure. React Aria fills the list after the first effect: the nav's size change measures it.
function useFolded(items: readonly BreadcrumbItem[]) {
  const nav = useRef<HTMLElement>(null);
  const trail = items.map((item) => item.id).join(' ');
  // Tied to its trail: a new trail is drawn whole first, so it can be measured whole.
  const [state, setState] = useState({ trail, folded: false });
  const folded = state.trail === trail && state.folded;
  const isFolded = useRef(folded);
  isFolded.current = folded;
  useLayoutEffect(() => {
    const box = nav.current;
    if (!box || items.length < 3) return;
    let need = 0;
    const fit = () => {
      const list = box.querySelector('ol');
      if (list && !isFolded.current) {
        // At its own full width: on the nav's width the last step shrinks into its ellipsis and the
        // trail always "fits", so a phone wrapped it onto two rows instead of folding.
        const own = list.style.cssText;
        list.style.cssText = `${own};flex-wrap:nowrap;width:max-content`;
        need = list.scrollWidth;
        list.style.cssText = own;
      }
      setState({ trail, folded: box.clientWidth + 1 < need });
    };
    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(box);
    return () => sizes.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the trail's ids stand for its items
  }, [trail]);
  return [nav, folded] as const;
}

// The trail to the current page. The steps read from the start (right) to the end, the chevron between
// them is turned for a right-to-left page by HeroUI's own rule, and the last step is the page itself.
// A trail wider than its place (a phone's top bar) keeps the first step and the page: the steps between
// fold into a menu, and the page's name is cut with an ellipsis rather than wrapped onto a second row.
export function Breadcrumbs({ items, label, className }: BreadcrumbsProps) {
  const [nav, tooWide] = useFolded(items);
  const last = items.length - 1;
  const middle = items.slice(1, last);
  const folded = tooWide && middle.every((step) => textOf(step) !== '');
  return (
    <nav
      ref={nav}
      aria-label={label ?? t.breadcrumbs.label}
      data-folded={folded || undefined}
      className={['min-w-0 flex-1', className].filter(Boolean).join(' ')}
    >
      <HeroBreadcrumbs aria-label={undefined} className="nasim-trail flex-wrap">
        {items.flatMap((item, index) => {
          const step = (
            <HeroBreadcrumbs.Item
              key={item.id}
              href={index === last ? undefined : item.href}
              className={[
                index === last ? 'min-w-0' : 'pointer-coarse:min-h-11',
                folded && index > 0 && index < last ? 'hidden' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {item.label}
            </HeroBreadcrumbs.Item>
          );
          if (!(folded && index === 1)) return [step];
          return [
            <HeroBreadcrumbs.Item
              key="nasim-folded"
              className="pointer-coarse:min-h-11"
            >
              {() => (
                <>
                  <Dropdown>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="ghost"
                      aria-label={t.breadcrumbs.folded}
                    >
                      <MoreIcon className="rotate-90" />
                    </Button>
                    <Dropdown.Popover placement="bottom start">
                      <Dropdown.Menu aria-label={t.breadcrumbs.folded}>
                        <MenuItems
                          items={middle.map((step) => ({
                            id: step.id,
                            label: textOf(step),
                            href: step.href,
                          }))}
                        />
                      </Dropdown.Menu>
                    </Dropdown.Popover>
                  </Dropdown>
                  <svg
                    aria-hidden
                    data-slot="breadcrumbs-separator"
                    className="breadcrumbs__separator"
                    viewBox="0 0 16 16"
                    fill="none"
                  >
                    <path
                      d="m6 3.5 4.5 4.5L6 12.5"
                      stroke="currentColor"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </>
              )}
            </HeroBreadcrumbs.Item>,
            step,
          ];
        })}
      </HeroBreadcrumbs>
    </nav>
  );
}
