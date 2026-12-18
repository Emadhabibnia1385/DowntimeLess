'use client';

import { type ReactNode, useId, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-aria-components';
import { tv } from 'tailwind-variants';
import { ChevronDownIcon } from '../icons';
import { Button, Dropdown, Tooltip } from '../primitives';
import { useRoute } from '../providers/NasimContext';
import { formatNumber, t } from '../strings';
import { MenuItems } from './MenuItems';
import { normalizePhrase } from './phrase';

const BADGE_CAP = 99;

const sideNav = tv({
  slots: {
    groups: 'flex flex-col gap-3',
    groupLabel: 'px-3 pb-1 text-xs font-medium text-muted',
    // A rail has no room for a heading: a short rule keeps the groups apart.
    groupRule: 'mx-auto mb-2 h-px w-6 bg-border',
    list: 'flex flex-col gap-0.5',
    link: 'relative flex min-h-9 w-full items-center gap-3 rounded-md px-3 py-1.5 text-start text-sm font-medium no-underline outline-none transition-colors pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus',
    mark: 'absolute inset-y-2.5 start-1 w-1 rounded-full bg-accent',
    // The icon of an entry: bare, or on a tile of its own in a comfortable sidebar.
    icon: 'shrink-0',
    // An entry without an icon still needs a face in the rail: the first letter of its name.
    letter: 'grid size-5 shrink-0 place-items-center text-xs font-semibold',
    label: 'line-clamp-2 min-w-0 leading-snug',
    badge:
      'ms-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-foreground tabular-nums',
    // In the rail a count is a dot on the icon's corner; the words still say how many.
    dot: 'absolute end-2 top-1.5 size-2 rounded-full bg-accent ring-2 ring-surface',
    chevron:
      'ms-auto size-4 shrink-0 text-muted transition-transform motion-reduce:transition-none',
    // Opens by growing its row from nothing; hidden from the keyboard and a screen reader while shut.
    sub: 'grid transition-[grid-template-rows,visibility] duration-200 ease-out motion-reduce:transition-none',
    // What is cut while the row grows. The room for a focus ring is the list's own padding, inside the
    // cut: padding on the cut box itself would keep a shut entry a few pixels tall.
    subClip: 'min-h-0 overflow-hidden',
    subList: 'ms-5 flex flex-col gap-0.5 border-s border-border py-1 ps-2 pe-1',
    // Pinned above the entries it filters (tokens.css): a drawer opened at a deep page keeps it in sight.
    filter: 'nasim-nav-filter',
    filterBox:
      'h-9 w-full rounded-md border border-(--field-border-rest) bg-(--field-background) px-3 text-sm text-foreground outline-none placeholder:text-(--field-placeholder) pointer-coarse:h-11 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-focus',
    empty: 'px-3 pt-3 text-sm text-muted',
  },
  variants: {
    current: {
      true: { link: 'bg-surface-tertiary text-foreground' },
      false: {
        link: 'text-muted hover:bg-surface-secondary hover:text-foreground',
      },
    },
    // A shut entry that holds the page on screen: it says so without wearing the page's own fill.
    holds: { true: { link: 'text-foreground' } },
    isOpen: {
      true: { chevron: 'rotate-180', sub: 'visible grid-rows-[1fr]' },
      false: { sub: 'invisible grid-rows-[0fr]' },
    },
    isRail: {
      true: {
        link: 'justify-center px-0',
        label: 'sr-only',
        list: 'items-stretch',
      },
    },
    // Roomy: for an app with few pages, whose sidebar can give each entry its own space.
    density: {
      compact: {},
      comfortable: {
        list: 'gap-1.5',
        link: 'min-h-14 gap-3.5 rounded-2xl border border-transparent py-2 text-base pointer-coarse:min-h-14',
        icon: 'grid size-10 place-items-center rounded-xl border border-border bg-surface-secondary [&>svg]:size-5',
        subList: 'ms-8',
      },
    },
  },
  compoundVariants: [
    {
      density: 'comfortable',
      current: true,
      class: {
        link: 'border-border bg-accent-soft font-bold',
        icon: 'border-transparent bg-accent text-accent-foreground',
      },
    },
  ],
  defaultVariants: { density: 'compact' },
});

/** One entry of a side navigation: a link, or with `items` a button that opens the pages under it. */
export type SideNavItem = {
  /**
   * Where it goes; the provider's `navigate` follows it. On an entry with `items` it is the address
   * its pages share (`/admin/sources`): the entry opens them and is not a link itself. A page under
   * that address with no entry of its own (`/admin/sources/import`) opens and marks the entry.
   */
  href: string;
  /** The entry's words, from the app's strings. */
  label: string;
  /** Decorative; the label is the name. */
  icon?: ReactNode;
  /**
   * The entry of the page on screen. Leave it out of every entry and Nasim finds it from the address
   * (the longest `href` the path starts with); set it on any entry and the app decides for all.
   */
  isCurrent?: boolean;
  /** How many things wait here: a pill at the entry's end; nothing for zero or none. */
  badge?: number;
  /**
   * The pages under this entry, one level deep. It opens by itself on any of them, and on any page
   * under their addresses: a third level belongs in `NavTabs` on the page, and its address
   * (`/admin/sources/dns/sold`) still marks its second-level entry (`/admin/sources/dns`).
   */
  items?: SideNavItem[];
};

/** Entries under a heading. */
export type SideNavGroup = {
  /** Unique among the groups: it ties the heading to its list. */
  id: string;
  /** Names the group on screen and for a screen reader. */
  label: string;
  /** The group's entries; a group with none is left out. */
  items: SideNavItem[];
};

export type SideNavProps = {
  /** Names the navigation landmark («پیمایش اصلی»). */
  label: string;
  /** A flat list, or groups under their labels (a group with no items is left out). */
  items: SideNavItem[] | SideNavGroup[];
  /** Reads a badge to a screen reader, given the count in Persian digits; defaults to «۳ مورد در انتظار». */
  badgeLabel?: (count: string) => string;
  /**
   * `"comfortable"` for an app with few pages: taller entries and each icon on a tile.
   * @default 'compact'
   */
  density?: 'compact' | 'comfortable';
  /** A rail of icons: each entry is named by a tooltip, and an entry with `items` opens them in a menu. */
  isCollapsed?: boolean;
  /**
   * A box above the entries that keeps only those whose words hold what is typed, the pages under an
   * entry included. For a long navigation; not shown in the rail.
   */
  isFilterable?: boolean;
  /** A link was pressed (a drawer closes itself here). */
  onNavigate?: () => void;
  className?: string;
};

type Density = NonNullable<SideNavProps['density']>;

const isGrouped = (
  items: SideNavItem[] | SideNavGroup[],
): items is SideNavGroup[] => items.length > 0 && !('href' in items[0]!);

// The path of an address, without a trailing slash; a link to a place on the page (`#top`) has none.
function pathOf(href: string) {
  const path = href.split(/[?#]/)[0]!;
  return path.length > 1 ? path.replace(/\/$/, '') : path;
}

const isUnder = (path: string, base: string) =>
  base === '/'
    ? path.length > 1 && path.startsWith('/')
    : path.startsWith(`${base}/`);

// ponytail: the browser says Back and Forward (popstate) and, where it has the Navigation API, every
// move. A router that only calls pushState in a browser without that API is read at the next render;
// hand the provider the router's own address (NasimApp from /next does) or set `isCurrent` for more.
function onMove(redraw: () => void) {
  const moves = (window as { navigation?: EventTarget }).navigation;
  window.addEventListener('popstate', redraw);
  moves?.addEventListener('currententrychange', redraw);
  return () => {
    window.removeEventListener('popstate', redraw);
    moves?.removeEventListener('currententrychange', redraw);
  };
}

// Which entry is the page on screen. The app's word wins: one `isCurrent` anywhere and nothing is
// guessed. Otherwise the entry whose address the path starts with, the longest one; a link other
// entries live under (`/admin` beside `/admin/users`) counts only when it is the path exactly, and
// an entry with pages counts for every page under its address that has no entry of its own.
const keyOf = (item: Pick<SideNavItem, 'href' | 'label'>) =>
  `${item.href} ${item.label}`;

/** Which of these links is the page on screen; NavTabs asks the same question as SideNav. */
export function useCurrentLink(
  links: readonly Pick<SideNavItem, 'href' | 'label' | 'isCurrent' | 'items'>[],
) {
  const route = useRoute();
  // A provider without the router's address counts moves: the browser's own is read then. A server
  // has none, and a store is how React draws the page again after hydrating what the server sent.
  const here = useSyncExternalStore(
    onMove,
    () => window.location.pathname,
    () => '',
  );
  if (links.some((link) => link.isCurrent !== undefined))
    return (item: Pick<SideNavItem, 'isCurrent'>) => Boolean(item.isCurrent);
  const path = pathOf(typeof route === 'string' ? route : here);
  const paths = links.map((link) => pathOf(link.href));
  let best = -1;
  paths.forEach((own, index) => {
    if (!own) return;
    const isRoot =
      !links[index]!.items?.length &&
      paths.some((other) => isUnder(other, own));
    const hit = path === own || (!isRoot && isUnder(path, own));
    // On a tie the later one: a section's own page (its first item, at the section's address) comes
    // after the section, and it is the page.
    if (hit && (best < 0 || own.length >= paths[best]!.length)) best = index;
  });
  // By key, not by object: a filtered branch is a copy of its entry.
  const found = best < 0 ? undefined : keyOf(links[best]!);
  return (item: Pick<SideNavItem, 'href' | 'label'>) => keyOf(item) === found;
}

// A name as a person means it: «تنظيمات» from an Arabic layout finds «تنظیمات», and «پنل ها» or
// «پنلها» finds «پنل‌ها» (spaces count no more than the half-space does).
const foldName = (value: string) => normalizePhrase(value).replaceAll(' ', '');

// What the filter keeps: an entry whose words hold the text, or a branch with only its matching pages.
function keep(items: SideNavItem[], text: string): SideNavItem[] {
  if (!text) return items;
  const has = (item: SideNavItem) => foldName(item.label).includes(text);
  return items.flatMap((item) => {
    if (has(item)) return [item];
    const pages = item.items?.filter(has);
    return pages?.length ? [{ ...item, items: pages }] : [];
  });
}

type EntryProps = {
  item: SideNavItem;
  isCurrent: (item: SideNavItem) => boolean;
  /** A filter is typed: every branch stays open on what it kept. */
  isFiltering: boolean;
  badgeLabel: (count: string) => string;
  onNavigate?: () => void;
  density: Density;
  isRail: boolean;
};

function Face({
  item,
  density,
  isRail,
  current,
}: Pick<EntryProps, 'item' | 'density' | 'isRail'> & { current: boolean }) {
  const slots = sideNav({ density, current });
  if (item.icon)
    return (
      <span
        aria-hidden
        data-slot={density === 'comfortable' ? 'nav-tile' : undefined}
        className={slots.icon()}
      >
        {item.icon}
      </span>
    );
  return isRail ? (
    <span aria-hidden className={slots.letter()}>
      {item.label.trim().charAt(0)}
    </span>
  ) : null;
}

// A long list opens at the page on screen, not at its top: the phone's drawer showed the open group's
// heading and cut the current entry under its fold.
// Only inside a box that scrolls the list itself (AppShell's sidebar and drawer): with none the page
// is the scroller, and a page must not jump to its sidebar as it opens.
function revealEntry(link: HTMLElement | null) {
  let box = link?.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY))
    box = box.parentElement;
  if (box && box !== document.body && box !== document.documentElement)
    link?.scrollIntoView?.({ block: 'nearest' });
}

function LinkEntry({
  item,
  isCurrent,
  badgeLabel,
  onNavigate,
  density,
  isRail,
}: EntryProps) {
  const note = useId();
  const current = isCurrent(item);
  const slots = sideNav({ density, current, isRail });
  const count = item.badge && item.badge > 0 ? item.badge : 0;
  const shown = formatNumber(Math.min(count, BADGE_CAP));
  const link = (
    <Link
      ref={current ? revealEntry : undefined}
      href={item.href}
      onPress={onNavigate}
      aria-current={current ? 'page' : undefined}
      aria-describedby={count ? note : undefined}
      className={slots.link()}
    >
      <Face item={item} density={density} isRail={isRail} current={current} />
      <span className={slots.label()}>{item.label}</span>
      {count ? (
        isRail ? (
          <span aria-hidden className={slots.dot()} />
        ) : (
          <span aria-hidden className={slots.badge()}>
            {count > BADGE_CAP ? `${shown}+` : shown}
          </span>
        )
      ) : null}
      {current ? <span aria-hidden className={slots.mark()} /> : null}
    </Link>
  );
  return (
    <li>
      {isRail ? (
        <Tooltip delay={200}>
          {link}
          <Tooltip.Content placement="end">{item.label}</Tooltip.Content>
        </Tooltip>
      ) : (
        link
      )}
      {count ? (
        <span id={note} className="sr-only">
          {badgeLabel(formatNumber(count))}
        </span>
      ) : null}
    </li>
  );
}

// An entry with pages under it: a button that opens them in place (never a link and a toggle in one,
// which a keyboard cannot tell apart), or in the rail a menu beside it.
function BranchEntry(props: EntryProps) {
  const { item, isCurrent, density, isRail, isFiltering } = props;
  const listId = useId();
  const children = item.items ?? [];
  // On a page of its own that has no entry: the entry itself is where the person is.
  const isOwn = isCurrent(item);
  const holds = isOwn || children.some(isCurrent);
  // The person's own press outlives a page change; until then it is open on its own pages.
  const [pressed, setPressed] = useState<boolean>();
  const isOpen = isFiltering || (pressed ?? holds);
  // The bar is for the eye; a screen reader hears the same from aria-current, on the entry that
  // stands for the page while the link that is the page cannot be reached.
  const isMarked = isRail ? holds : isOwn || (holds && !isOpen);
  const slots = sideNav({ density, current: false, holds, isOpen, isRail });
  if (isRail)
    return (
      <li>
        <Dropdown>
          <Tooltip delay={200}>
            <Button
              variant="ghost"
              aria-label={item.label}
              aria-current={isMarked ? 'true' : undefined}
              className={slots.link()}
            >
              <Face item={item} density={density} isRail current={false} />
              {isMarked ? <span aria-hidden className={slots.mark()} /> : null}
            </Button>
            <Tooltip.Content placement="end">{item.label}</Tooltip.Content>
          </Tooltip>
          <Dropdown.Popover placement="end top">
            <Dropdown.Menu aria-label={item.label}>
              <MenuItems
                items={children.map((child) => ({
                  id: child.href,
                  label: child.label,
                  href: child.href,
                  icon: child.icon,
                }))}
              />
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      </li>
    );
  return (
    <li>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-current={isMarked ? 'true' : undefined}
        className={slots.link()}
        // While the filter holds a branch open a press could not shut it, and would be remembered as
        // «shut» once the box is emptied.
        onClick={() => {
          if (!isFiltering) setPressed(!isOpen);
        }}
      >
        <Face item={item} density={density} isRail={false} current={false} />
        <span className={slots.label()}>{item.label}</span>
        <ChevronDownIcon aria-hidden className={slots.chevron()} />
        {isMarked ? <span aria-hidden className={slots.mark()} /> : null}
      </button>
      <div id={listId} className={slots.sub()}>
        <div className={slots.subClip()}>
          <ul className={slots.subList()}>
            {children.map((child) => (
              <LinkEntry
                key={child.href + child.label}
                {...props}
                item={child}
              />
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}

function EntryList({
  items,
  ...rest
}: Omit<EntryProps, 'item'> & { items: SideNavItem[] }) {
  return (
    <ul
      className={sideNav({ density: rest.density, isRail: rest.isRail }).list()}
    >
      {items.map((item) =>
        item.items?.length ? (
          <BranchEntry key={item.href + item.label} item={item} {...rest} />
        ) : (
          <LinkEntry key={item.href + item.label} item={item} {...rest} />
        ),
      )}
    </ul>
  );
}

/**
 * A side navigation on its own: links, groups under headings, entries that open the pages under them,
 * and a rail of icons. AppShell draws it in its sidebar and its drawer; a layout of your own can too.
 */
export function SideNav({
  label,
  items,
  badgeLabel = t.shell.badge,
  density = 'compact',
  isCollapsed = false,
  isFilterable = false,
  onNavigate,
  className,
}: SideNavProps) {
  const id = useId();
  const slots = sideNav();
  const [query, setQuery] = useState('');
  const text = isFilterable && !isCollapsed ? foldName(query) : '';
  const all = isGrouped(items) ? items : undefined;
  const isCurrent = useCurrentLink(
    (all
      ? all.flatMap((group) => group.items)
      : (items as SideNavItem[])
    ).flatMap((item) => [item, ...(item.items ?? [])]),
  );
  const groups = all?.map((group) => ({
    ...group,
    items: keep(group.items, text),
  }));
  const top = groups
    ? groups.flatMap((group) => group.items)
    : keep(items as SideNavItem[], text);
  const shared = {
    isCurrent,
    isFiltering: Boolean(text),
    badgeLabel,
    onNavigate,
    density,
    isRail: isCollapsed,
  };
  return (
    <nav
      aria-label={label}
      data-collapsed={isCollapsed || undefined}
      className={className}
    >
      {isFilterable && !isCollapsed ? (
        <div className={slots.filter()}>
          <input
            type="search"
            value={query}
            aria-label={t.shell.filterNav}
            placeholder={t.shell.filterNav}
            className={slots.filterBox()}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // The first Escape empties the box; only the next one reaches the drawer and closes it.
              if (event.key === 'Escape' && query) {
                event.preventDefault();
                event.stopPropagation();
                setQuery('');
              }
            }}
          />
          <p
            role="status"
            className={text && !top.length ? slots.empty() : 'sr-only'}
          >
            {text && !top.length ? t.shell.noNavMatch : ''}
          </p>
        </div>
      ) : null}
      {groups ? (
        <div className={slots.groups()}>
          {groups
            .filter((group) => group.items.length > 0)
            .map((group, index) => (
              <div
                key={group.id}
                role="group"
                aria-labelledby={`${id}-${group.id}`}
              >
                <p
                  id={`${id}-${group.id}`}
                  className={isCollapsed ? 'sr-only' : slots.groupLabel()}
                >
                  {group.label}
                </p>
                {isCollapsed && index > 0 ? (
                  <span aria-hidden className={`block ${slots.groupRule()}`} />
                ) : null}
                <EntryList items={group.items} {...shared} />
              </div>
            ))}
        </div>
      ) : (
        <EntryList items={top} {...shared} />
      )}
    </nav>
  );
}
