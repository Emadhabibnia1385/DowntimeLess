'use client';

import { Dropdown, Header, Label, Separator } from '@heroui/react';
import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';

export type MenuAction = {
  id: string;
  label: string;
  /** An address makes the item a link; the host router takes it. */
  href?: string;
  /** Drawn before the words; hidden from a screen reader, which hears the label. */
  icon?: ReactNode;
  /** `"danger"` tints the item and moves it to the end, after a separator. */
  tone?: 'danger';
  /**
   * The heading of the item's group («اشتراک», «حجم و زمان»). Items with the same section are drawn
   * together under it, in the order the sections first appear; a long menu reads as a few short ones.
   */
  section?: string;
};

const menuItem = tv({
  slots: {
    icon: 'inline-flex size-4 shrink-0 items-center justify-center text-muted',
  },
  variants: {
    tone: {
      danger: { icon: 'text-danger' },
    },
  },
});

/** One group of a menu: its heading (none for the items without a section) and its items. */
export type MenuGroup = { heading?: string; items: MenuAction[] };

// The items in their groups: sections in the order they first appear, the dangerous ones last on their
// own, whatever their place or section, so a destructive press is never next to an ordinary one.
export function groupMenu(items: readonly MenuAction[]): MenuGroup[] {
  const groups: MenuGroup[] = [];
  const byHeading = new Map<string, MenuGroup>();
  for (const item of items) {
    if (item.tone === 'danger') continue;
    const key = item.section ?? '';
    let group = byHeading.get(key);
    if (!group) {
      group = { heading: item.section, items: [] };
      byHeading.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  const danger = items.filter((item) => item.tone === 'danger');
  if (danger.length) groups.push({ items: danger });
  return groups;
}

function Item({ item }: { item: MenuAction }) {
  const slots = menuItem({ tone: item.tone });
  return (
    <Dropdown.Item
      id={item.id}
      href={item.href}
      textValue={item.label}
      variant={item.tone === 'danger' ? 'danger' : 'default'}
    >
      {item.icon ? (
        <span aria-hidden className={slots.icon()}>
          {item.icon}
        </span>
      ) : null}
      <Label>{item.label}</Label>
    </Dropdown.Item>
  );
}

// The items of a dropdown menu in their sections, a separator between groups, the dangerous ones last.
export function MenuItems({ items }: { items: readonly MenuAction[] }) {
  const groups = groupMenu(items);
  return (
    <>
      {groups.map((group, index) => (
        <MenuGroupView
          key={group.heading ?? `group-${index}`}
          group={group}
          isFirst={index === 0}
        />
      ))}
    </>
  );
}

function MenuGroupView({
  group,
  isFirst,
}: {
  group: MenuGroup;
  isFirst: boolean;
}) {
  const items = group.items.map((item) => <Item key={item.id} item={item} />);
  return (
    <>
      {isFirst ? null : <Separator />}
      {group.heading ? (
        <Dropdown.Section>
          <Header>{group.heading}</Header>
          {items}
        </Dropdown.Section>
      ) : (
        items
      )}
    </>
  );
}
