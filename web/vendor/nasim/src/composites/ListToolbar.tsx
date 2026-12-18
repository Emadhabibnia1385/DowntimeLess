'use client';

import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';
import { formatNumber } from '../strings';
import { SearchBox } from './SearchBox';
import { Tabs } from './Tabs';
import { ToolbarProvider, useToolbar } from './toolbarContext';
import { Columns, Facet, Sort } from './ToolbarMenus';
import { Filters } from './ToolbarFilters';
import { AutoRefresh, Refresh } from './ToolbarRefresh';

const toolbar = tv({
  slots: {
    // One row when there is room. Narrow, the search has the first row to itself (its placeholder was
    // cut mid-word beside four bare icons), the tabs come next on a row of their own that scrolls
    // sideways (a status is the first thing a person narrows by), then one row of tools: Filters, a
    // compact Sort and the primary action at its end. Placed by `order`, whatever order the screen
    // wrote them in. «Narrow» is the toolbar's own width (40rem, the
    // window's `sm`), so a list in an 18rem pane folds as a phone does.
    // As wide as its box: a size container has no width of its own, and in a box that fits its
    // content (a flex row that does not grow) it would fold to nothing.
    frame: '@container w-full min-w-0',
    root: 'flex flex-wrap items-center gap-2',
    search:
      'min-w-0 flex-1 basis-full @max-[40rem]:-order-2 @min-[40rem]:max-w-sm @min-[40rem]:basis-24',
    tabs: 'min-w-0 max-w-full basis-full overflow-x-auto @max-[40rem]:-order-1 @min-[40rem]:basis-auto',
    count: 'ms-1.5 text-xs text-muted tabular-nums',
    actions: 'ms-auto flex flex-wrap items-center gap-2',
  },
});

const slots = toolbar();

type ListToolbarProps = {
  /** Names the group of controls («فیلتر کاربران»). */
  label: string;
  /** Every control in the toolbar is off (the first load, a failed one); `Actions` are the screen's own. */
  isDisabled?: boolean;
  children: ReactNode;
  className?: string;
};

/** The props of `ListToolbar.Search`. */
export type ListToolbarSearchProps = {
  /** What is searched: it names the box, which has no visible label. */
  label: string;
  /** The words in the box. */
  value: string;
  /** Called on every change of the words. */
  onChange: (value: string) => void;
  /** Enter searches at once (the list state's `searchProps` gives it). */
  onSubmit?: (value: string) => void;
  /**
   * The box's placeholder.
   * @default label
   */
  placeholder?: string;
};

/** The props of `ListToolbar.Tabs`. */
export type ListToolbarTabsProps = {
  /** Names the tab list («وضعیت»). */
  label: string;
  /** `count` is how many rows the status holds, said after its name in Persian digits. */
  items: readonly { id: string; label: string; count?: number }[];
  /** The chosen tab's `id`. */
  value: string;
  /** Called with the `id` of the tab pressed. */
  onChange: (id: string) => void;
};

function ToolbarSearch(props: ListToolbarSearchProps) {
  const { isDisabled } = useToolbar();
  return (
    <div className={slots.search()}>
      <SearchBox {...props} isDisabled={isDisabled} />
    </div>
  );
}

function ToolbarTabs({ label, items, value, onChange }: ListToolbarTabsProps) {
  const { isDisabled } = useToolbar();
  return (
    <Tabs
      className={slots.tabs()}
      label={label}
      // A name and its count stay on one line; the row scrolls instead.
      isSingleLine
      selectedKey={value}
      onSelectionChange={onChange}
      items={items.map((item) => ({
        id: item.id,
        isDisabled,
        label:
          item.count === undefined ? (
            item.label
          ) : (
            <>
              {item.label}{' '}
              <span className={slots.count()}>{formatNumber(item.count)}</span>
            </>
          ),
      }))}
    />
  );
}

function ToolbarActions({ children }: { children: ReactNode }) {
  return <div className={slots.actions()}>{children}</div>;
}

/**
 * The bar above a list: a search, status tabs with counts, facet buttons that wear their chosen value, a
 * sort menu, a refresh button with auto-refresh, the column menu, and the primary action at the end.
 * Each part is a member (`ListToolbar.Facet`) and is used only if the screen needs it.
 */
export function ListToolbar({
  label,
  isDisabled = false,
  children,
  className,
}: ListToolbarProps) {
  return (
    <ToolbarProvider value={{ isDisabled }}>
      <div className={slots.frame()}>
        <div
          role="group"
          aria-label={label}
          className={slots.root({ className })}
        >
          {children}
        </div>
      </div>
    </ToolbarProvider>
  );
}

ListToolbar.Search = ToolbarSearch;
ListToolbar.Tabs = ToolbarTabs;
ListToolbar.Facet = Facet;
ListToolbar.Sort = Sort;
ListToolbar.Columns = Columns;
ListToolbar.Refresh = Refresh;
ListToolbar.Filters = Filters;
ListToolbar.AutoRefresh = AutoRefresh;
ListToolbar.Actions = ToolbarActions;
