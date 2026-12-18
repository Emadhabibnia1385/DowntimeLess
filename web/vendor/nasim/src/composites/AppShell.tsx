'use client';

import { Drawer } from '@heroui/react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-aria-components';
import { tv } from 'tailwind-variants';
import { MenuIcon } from '../icons';
import { Button, Tooltip } from '../primitives';
import { useBottomBar } from '../providers/bottomBar';
import { useRoute } from '../providers/NasimContext';
import { LayerDepth, useLayer } from '../providers/overlays';
import { t } from '../strings';
import { NotchTabBar } from './NotchTabBar';
import { SideNav, type SideNavGroup, type SideNavItem } from './SideNav';

const shell = tv({
  slots: {
    // The page's paddings are variables, so a view that fills the screen under the bar can subtract
    // them (with --nasim-header-height, which the bar publishes on <html>).
    root: 'flex min-h-dvh bg-background text-foreground [--nasim-main-pad-top:1.5rem] [--nasim-main-pad-bottom:calc(1.5rem+max(var(--nasim-safe-bottom),var(--nasim-bottom-bar,0px)))]',
    aside:
      'sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-e border-border bg-surface lg:flex',
    brand: 'flex min-h-16 items-center px-4',
    // The filter box brings its own top room: the padding would leave a strip above the pinned box
    // where entries show through.
    nav: 'flex-1 overflow-y-auto px-3 py-2 has-[>.nasim-nav-filter]:pt-0',
    footer: 'border-t border-border p-3',
    column: 'flex min-w-0 flex-1 flex-col',
    // Under Telegram's own bar or a notch the header grows by the inset instead of sliding under it.
    header:
      'sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b border-border bg-surface px-page pt-(--nasim-safe-top) sm:min-h-16 sm:gap-3 sm:pl-[max(1.5rem,var(--nasim-safe-left))] sm:pr-[max(1.5rem,var(--nasim-safe-right))]',
    lead: 'flex min-w-0 flex-1 items-center',
    // One row at every width: the trail before it gives way, never the bar's height.
    topbar: 'ms-auto flex shrink-0 items-center justify-end gap-2 py-1.5',
    // The last row clears the home indicator and a bar the app draws at the bottom (useBottomBar).
    main: 'mx-auto w-full flex-1 px-page pt-(--nasim-main-pad-top) pb-[calc(1.5rem+max(var(--nasim-safe-bottom),var(--nasim-bottom-bar,0px)))] focus:outline-none sm:pl-[max(1.5rem,var(--nasim-safe-left))] sm:pr-[max(1.5rem,var(--nasim-safe-right))]',
    // The drawer clears the notch, Telegram's bars and the home indicator, as every Nasim overlay does.
    drawer:
      'nasim-nav-drawer pt-[max(1.5rem,var(--nasim-safe-top))] pb-[max(1.5rem,var(--nasim-safe-bottom))] data-[placement=right]:pr-[max(1.5rem,var(--nasim-safe-right))] data-[placement=left]:pl-[max(1.5rem,var(--nasim-safe-left))]',
    // Thumb reach: a bar along the bottom edge on a phone, clear of the home indicator and the notch.
    tabBar:
      'fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-safe pb-(--nasim-safe-bottom) lg:hidden',
    tabList: 'mx-auto flex max-w-lg',
    tab: 'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-xs font-medium no-underline outline-none transition-colors focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus',
    tabIcon:
      'flex h-7 w-14 items-center justify-center rounded-full transition-colors [&>svg]:size-5',
  },
  variants: {
    current: {
      true: {
        tab: 'text-foreground',
        tabIcon: 'bg-accent-soft text-accent-soft-foreground',
      },
      false: {
        tab: 'text-muted hover:text-foreground',
      },
    },
    width: {
      contained: { main: 'max-w-7xl' },
      full: { main: 'max-w-none' },
    },
    // Roomy: for an app with few pages, whose sidebar can give each entry its own space.
    density: {
      compact: {},
      comfortable: { aside: 'w-70', brand: 'min-h-20 px-5' },
    },
    // The width moves only after the person's own press: a rail remembered from the last visit is
    // drawn at once, never slid into on every page load.
    hasMoved: {
      true: {
        aside:
          'transition-[width] duration-200 ease-out motion-reduce:transition-none',
      },
    },
    // A rail of icons: the page gets the width back, each entry keeps its place.
    isRail: {
      true: {
        aside: 'w-16',
        brand: 'justify-center overflow-hidden px-0',
        nav: 'px-2',
        footer: 'flex justify-center px-2',
      },
    },
  },
  defaultVariants: { width: 'contained', density: 'compact' },
});

/** One entry in the sidebar and the drawer: a link, or with `items` a button that opens the pages under it. */
export type AppShellNavItem = SideNavItem;

/** A top destination in the phone's tab bar: always a label, and an icon above it. */
export type AppShellTabItem = {
  /** Where it goes; the provider's `navigate` follows it. */
  href: string;
  /** The tab's words: shown under its icon in the `"bar"` variant, and the link's name in both. */
  label: string;
  /** Decorative; the label is the name. */
  icon: ReactNode;
  /** The app knows the route: the destination of the page on screen (its section, not only its exact address). */
  isCurrent?: boolean;
};

/** Entries under a heading in the sidebar and the drawer. */
export type AppShellNavGroup = SideNavGroup;

type AppShellProps = {
  /** The mark or wordmark: at the top of the sidebar and in the phone's bar. */
  brand: ReactNode;
  /** Names the navigation landmark of the sidebar and the drawer. */
  navLabel: string;
  /**
   * Names the phone's tab bar («دسترسی سریع»), a navigation landmark of its own beside the sidebar's.
   * The two are never shown at one width, but axe without CSS sees both and reports one name twice
   * (`landmark-unique`): pass it whenever `tabs` is set.
   * @default navLabel
   */
  tabsLabel?: string;
  /** A flat list, or groups under their labels (a group with no items is left out). */
  nav: AppShellNavItem[] | AppShellNavGroup[];
  /** Reads a badge to a screen reader, given the count in Persian digits; defaults to «۳ مورد در انتظار». */
  badgeLabel?: (count: string) => string;
  /** The bar's start: a breadcrumb trail or a title. It replaces the brand in the phone's bar. */
  header?: ReactNode;
  /** The page's width: capped and centred by default, or the whole width beside the sidebar. */
  contentWidth?: 'contained' | 'full';
  /** The bar's end: page actions, a merchant switcher, an environment badge. */
  topbar?: ReactNode;
  /** Under the navigation: the person's menu, the attribution. */
  sidebarFooter?: ReactNode;
  /**
   * The bar gets a button that folds the sidebar into a rail of icons and back, from `lg` up; the
   * choice is kept on the device. Give every entry an `icon`: one without shows its first letter.
   */
  isCollapsible?: boolean;
  /** The mark alone, for the rail; without it the brand is cut to the rail's width. */
  brandMark?: ReactNode;
  /** What the rail shows under the navigation (an avatar-only menu); without it, nothing. */
  railFooter?: ReactNode;
  /** Above the page: an offline notice, a sandbox warning. */
  banner?: ReactNode;
  /**
   * The phone's tab bar: the three to five places people go most, under the page below `lg`. The
   * drawer still holds the whole navigation.
   */
  tabs?: AppShellTabItem[];
  /**
   * How the tab bar is drawn: `"bar"` along the bottom edge with each label shown, or `"notch"`, a
   * floating bar of icons (named for a screen reader) with a bubble that slides to the page on screen
   * and rests on the middle tab on a page of none.
   * @default 'bar'
   */
  tabsVariant?: 'bar' | 'notch';
  /**
   * `"comfortable"` for an app with few pages: a wider sidebar, taller entries and each icon on a tile.
   * The drawer's entries follow.
   * @default 'compact'
   */
  navDensity?: 'compact' | 'comfortable';
  /** A box above the sidebar's entries (and the drawer's) that finds a page by its name. */
  isNavFilterable?: boolean;
  children: ReactNode;
};

function TabBar({ label, tabs }: { label: string; tabs: AppShellTabItem[] }) {
  const bar = useBottomBar<HTMLElement>();
  const slots = shell();
  return (
    <nav
      ref={bar}
      aria-label={label}
      data-slot="tab-bar"
      className={slots.tabBar()}
    >
      <ul className={slots.tabList()}>
        {tabs.map((tab) => {
          const own = shell({ current: Boolean(tab.isCurrent) });
          return (
            <li key={tab.href} className="min-w-0 flex-1">
              <Link
                href={tab.href}
                aria-current={tab.isCurrent ? 'page' : undefined}
                className={own.tab()}
              >
                <span aria-hidden className={own.tabIcon()}>
                  {tab.icon}
                </span>
                <span className="line-clamp-1 max-w-full">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// The bar's height, for `scroll-padding-top` (tokens.css): a focused element never ends up under it.
function usePublishedHeight() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const root = document.documentElement;
    const publish = () =>
      root.style.setProperty(
        '--nasim-header-height',
        `${Math.ceil(bar.getBoundingClientRect().height)}px`,
      );
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--nasim-header-height');
    };
  }, []);
  return ref;
}

const RAIL_KEY = 'nasim-sidebar';

// Whether the sidebar is folded, as the person left it on this device. It starts open, so a server
// render and the first client render agree.
// ponytail: a folded sidebar opens for one frame on a full page load; a script in <head> could set it first.
function useRail(isOn: boolean) {
  const [isRail, setRail] = useState(false);
  const [hasMoved, setMoved] = useState(false);
  useEffect(() => {
    try {
      setRail(localStorage.getItem(RAIL_KEY) === 'rail');
    } catch {
      // storage is closed (a private window, an embedded view): the choice lasts for the visit
    }
  }, []);
  const toggle = () => {
    setRail(!isRail);
    setMoved(true);
    try {
      localStorage.setItem(RAIL_KEY, isRail ? 'full' : 'rail');
    } catch {
      // as above
    }
  };
  return [isOn && isRail, toggle, hasMoved] as const;
}

// The frame of a dashboard: the sidebar from `lg` up, a sticky bar with a menu button that opens the
// same navigation in a drawer below it, and the page in the <main id="main"> landmark.
export function AppShell({
  brand,
  navLabel,
  tabsLabel = navLabel,
  nav,
  badgeLabel = t.shell.badge,
  header,
  contentWidth,
  topbar,
  sidebarFooter,
  isCollapsible = false,
  brandMark,
  railFooter,
  banner,
  tabs,
  tabsVariant = 'bar',
  navDensity = 'compact',
  isNavFilterable = false,
  children,
}: AppShellProps) {
  const [open, setOpen] = useState(false);
  // The drawer comes in from the side the page starts at, and is swiped back to it: right in Persian,
  // left in a left-to-right page. Read from the page when it opens, as React Aria's locale is Persian.
  const [side, setSide] = useState<'left' | 'right'>('right');
  // A page change from anywhere (a link in the footer, Back, the app's own redirect) closes the drawer:
  // it belongs to the page it was opened on.
  const route = useRoute();
  const [openedOn, setOpenedOn] = useState(route);
  if (openedOn !== route) {
    setOpenedOn(route);
    setOpen(false);
  }
  const { depth, overlay: layer } = useLayer({
    isOpen: open,
    onOpenChange: setOpen,
  });
  const bar = usePublishedHeight();
  const asideId = useId();
  const [isRail, toggleRail, hasMoved] = useRail(isCollapsible);
  const slots = shell({
    width: contentWidth,
    density: navDensity,
    isRail,
    hasMoved,
  });
  const foot = isRail ? railFooter : sidebarFooter;
  return (
    <div className={slots.root()}>
      <aside id={asideId} className={slots.aside()}>
        <div className={slots.brand()}>
          {isRail && brandMark ? brandMark : brand}
        </div>
        <SideNav
          label={navLabel}
          items={nav}
          badgeLabel={badgeLabel}
          density={navDensity}
          isCollapsed={isRail}
          isFilterable={isNavFilterable}
          className={slots.nav()}
        />
        {foot ? <div className={slots.footer()}>{foot}</div> : null}
      </aside>

      <div className={slots.column()}>
        <header ref={bar} className={slots.header()}>
          <Tooltip>
            <Button
              isIconOnly
              variant="ghost"
              className="size-11 min-h-11 min-w-11 shrink-0 lg:hidden"
              aria-label={t.shell.openMenu}
              aria-expanded={open}
              onPress={(event) => {
                setSide(
                  getComputedStyle(event.target).direction === 'ltr'
                    ? 'left'
                    : 'right',
                );
                setOpen(true);
              }}
            >
              <MenuIcon />
            </Button>
            <Tooltip.Content placement="bottom">
              {t.shell.openMenu}
            </Tooltip.Content>
          </Tooltip>
          {isCollapsible ? (
            <Tooltip>
              <Button
                isIconOnly
                variant="ghost"
                className="hidden shrink-0 lg:inline-flex"
                aria-label={
                  isRail ? t.shell.expandSidebar : t.shell.collapseSidebar
                }
                aria-controls={asideId}
                onPress={toggleRail}
              >
                <MenuIcon />
              </Button>
              <Tooltip.Content placement="bottom">
                {isRail ? t.shell.expandSidebar : t.shell.collapseSidebar}
              </Tooltip.Content>
            </Tooltip>
          ) : null}
          {header ? (
            <div className={slots.lead()}>{header}</div>
          ) : (
            <div className="lg:hidden">{brand}</div>
          )}
          {topbar ? <div className={slots.topbar()}>{topbar}</div> : null}
        </header>
        {banner}
        <main id="main" tabIndex={-1} className={slots.main()}>
          {children}
        </main>
      </div>
      {tabs?.length ? (
        tabsVariant === 'notch' ? (
          <NotchTabBar label={tabsLabel} tabs={tabs} />
        ) : (
          <TabBar label={tabsLabel} tabs={tabs} />
        )
      ) : null}

      <Drawer.Backdrop {...layer}>
        <Drawer.Content placement={side}>
          <Drawer.Dialog aria-label={navLabel} className={slots.drawer()}>
            <LayerDepth value={depth}>
              <Tooltip>
                <Drawer.CloseTrigger aria-label={t.shell.closeMenu} />
                <Tooltip.Content placement="bottom">
                  {t.shell.closeMenu}
                </Tooltip.Content>
              </Tooltip>
              <Drawer.Header>
                <Drawer.Heading>{brand}</Drawer.Heading>
              </Drawer.Header>
              {/* nasim-nav-scroll: a shade on the edge that hides more entries (tokens.css). */}
              <Drawer.Body className="nasim-nav-scroll">
                <SideNav
                  label={navLabel}
                  items={nav}
                  badgeLabel={badgeLabel}
                  onNavigate={() => setOpen(false)}
                  density={navDensity}
                  isFilterable={isNavFilterable}
                />
              </Drawer.Body>
              {sidebarFooter ? (
                <Drawer.Footer className="flex-col items-stretch justify-start border-t border-border pt-3">
                  {sidebarFooter}
                </Drawer.Footer>
              ) : null}
            </LayerDepth>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </div>
  );
}
