'use client';

import { useState } from 'react';
import { tv } from 'tailwind-variants';
import { MoreIcon } from '../icons';
import { Button, Dropdown } from '../primitives';
import { t } from '../strings';
import { BottomSheet } from './BottomSheet';
import { type MenuAction, MenuItems } from './MenuItems';
import { useIsNarrow } from './useIsNarrow';

type RowAction = Omit<MenuAction, 'href'>;

type RowActionsProps = {
  /** Names the button after its row («اقدام‌های sara»): a table has one of them in every row. */
  label?: string;
  /** `section` groups them under a heading; `tone: "danger"` puts one last, tinted. */
  items: readonly RowAction[];
  onAction: (id: string) => void;
};

const rowActions = tv({
  slots: {
    // 44px on a coarse pointer: a row's kebab often sits next to another small control.
    trigger: 'pointer-coarse:size-11',
    // A dozen items never run off the screen: the menu stops at the room there is, and scrolls.
    popover: 'max-h-[min(28rem,calc(100dvh-6rem))] overflow-y-auto',
    // In the phone's sheet each item is a thumb's row.
    sheetMenu: 'p-0 [&_.menu-item]:min-h-12',
  },
});

const slots = rowActions();

// The kebab of a row: a menu of what can be done to it, in its sections, the dangerous ones last. On a
// phone the same menu rises in a sheet from the bottom edge: anchored to the kebab, a dozen items were
// cut at the top of the screen (Seamless's accounts, audit S15), and a thumb reaches a sheet.
export function RowActions({
  label = t.rowActions.more,
  items,
  onAction,
}: RowActionsProps) {
  const isNarrow = useIsNarrow('sm');
  const [isOpen, setOpen] = useState(false);
  const menu = (className?: string, onPicked?: () => void) => (
    <Dropdown.Menu
      aria-label={label}
      className={className}
      onAction={(key) => {
        onPicked?.();
        onAction(String(key));
      }}
    >
      <MenuItems items={items} />
    </Dropdown.Menu>
  );
  if (isNarrow)
    return (
      <>
        <Button
          isIconOnly
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          size="sm"
          variant="ghost"
          className={slots.trigger()}
          onPress={() => setOpen(true)}
        >
          <MoreIcon />
        </Button>
        <BottomSheet isOpen={isOpen} onOpenChange={setOpen} title={label}>
          {menu(slots.sheetMenu(), () => setOpen(false))}
        </BottomSheet>
      </>
    );
  return (
    <Dropdown>
      <Button
        isIconOnly
        aria-label={label}
        size="sm"
        variant="ghost"
        className={slots.trigger()}
      >
        <MoreIcon />
      </Button>
      <Dropdown.Popover placement="bottom end" className={slots.popover()}>
        {menu()}
      </Dropdown.Popover>
    </Dropdown>
  );
}
