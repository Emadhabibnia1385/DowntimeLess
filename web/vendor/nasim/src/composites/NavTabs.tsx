'use client';

import { type KeyboardEvent, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-aria-components';
import { tv } from 'tailwind-variants';
import { BackIcon, ForwardIcon } from '../icons';
import { watchScrollEdges } from './scrollEdges';
import { useCurrentLink } from './SideNav';

// Tabs' own look (HeroUI's classes: the grey track, the raised pill on the current tab, one height),
// so a row of pages and a row of panels read as one thing. The frame is the border at rest and the 3:1
// field edge under more contrast (tokens.css).
const navTabs = tv({
  slots: {
    root: 'w-fit max-w-full rounded-[calc(var(--radius)*2.5)] border border-(--field-border-rest)',
    box: 'tabs__list-container',
    scroller:
      'overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
    list: 'tabs__list',
    item: 'flex',
    link: 'tabs__tab whitespace-nowrap no-underline pointer-coarse:min-h-11',
  },
});

type NavTab = {
  href: string;
  label: string;
  /**
   * The app knows the route: the tab of the page on screen. Leave it out of every tab and Nasim finds
   * it from the address, as SideNav does (the longest `href` the path starts with).
   */
  isCurrent?: boolean;
};

type NavTabsProps = {
  /** Names the navigation landmark. */
  label: string;
  items: readonly NavTab[];
  className?: string;
};

/**
 * Scrolls `item` into the sideways `scroller` only, never the page, with `room` to spare at the edge so
 * it does not stop under a fade. `scrollIntoView({ container })` would do it where it is supported.
 */
export function revealInStrip(
  scroller: HTMLElement | null | undefined,
  item: Element | null | undefined,
  room = 32,
) {
  if (!scroller || !item) return;
  const outer = scroller.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  if (inner.left < outer.left + room)
    scroller.scrollLeft += inner.left - outer.left - room;
  else if (inner.right > outer.right - room)
    scroller.scrollLeft += inner.right - outer.right + room;
}

const isRtl = (element: Element) =>
  getComputedStyle(element).direction === 'rtl';

// Arrow keys walk the row in the reading direction; Home and End go to its ends. Tab still visits each
// link: these are links to pages, not a tab list.
function walk(event: KeyboardEvent<HTMLUListElement>) {
  const links = Array.from(event.currentTarget.querySelectorAll('a'));
  const at = links.indexOf(document.activeElement as HTMLAnchorElement);
  if (at < 0) return;
  const back = isRtl(event.currentTarget) ? 'ArrowRight' : 'ArrowLeft';
  const ahead = isRtl(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight';
  const next =
    event.key === ahead
      ? Math.min(at + 1, links.length - 1)
      : event.key === back
        ? Math.max(at - 1, 0)
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? links.length - 1
            : undefined;
  if (next === undefined) return;
  event.preventDefault();
  links[next]?.focus();
}

function step(scroller: HTMLElement | null, toEnd: boolean) {
  if (!scroller) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Right to left, scrollLeft runs from 0 down: the end is the negative side.
  const sign = (toEnd ? 1 : -1) * (isRtl(scroller) ? -1 : 1);
  scroller.scrollBy({
    left: sign * scroller.clientWidth * 0.8,
    behavior: still ? 'auto' : 'smooth',
  });
}

// Sibling pages that share one menu entry, switched with a tab-looking bar. Each tab is a link to a page of
// its own (`aria-current`), not an in-page panel: `Tabs` is for panels. A row wider than its place
// scrolls: the side that hides more fades, the current tab is brought into view.
export function NavTabs({ label, items, className }: NavTabsProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const isCurrent = useCurrentLink(items);
  const current = items.find(isCurrent)?.href;
  const slots = navTabs();
  useLayoutEffect(() => {
    revealInStrip(
      scroller.current,
      scroller.current?.querySelector('[aria-current="page"]'),
    );
  }, [current]);
  return (
    <nav aria-label={label} className={slots.root({ className })}>
      <div
        ref={watchScrollEdges}
        data-slot="scroll-edges"
        className={slots.box()}
      >
        <div ref={scroller} className={slots.scroller()}>
          <ul
            className={slots.list()}
            data-orientation="horizontal"
            onKeyDown={walk}
          >
            {items.map((item) => {
              const on = isCurrent(item);
              return (
                <li key={item.href} className={slots.item()}>
                  <Link
                    href={item.href}
                    aria-current={on ? 'page' : undefined}
                    data-selected={on || undefined}
                    className={slots.link()}
                  >
                    {item.label}
                    {on ? (
                      <span aria-hidden className="tabs__indicator" />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        {/* For a mouse without a sideways wheel (the keyboard has the arrows, a finger swipes); HeroUI turns
            the button itself for a right-to-left page. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          data-slot="strip-prev"
          className="tabs__list-container__scroll-prev"
          onClick={() => step(scroller.current, false)}
        >
          <BackIcon />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          data-slot="strip-next"
          className="tabs__list-container__scroll-next"
          onClick={() => step(scroller.current, true)}
        >
          <ForwardIcon />
        </button>
      </div>
    </nav>
  );
}
