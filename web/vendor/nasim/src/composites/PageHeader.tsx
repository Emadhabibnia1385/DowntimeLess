'use client';

import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';
import { t } from '../strings';
import { BackIcon, MoreIcon } from '../icons';
import { Button, Dropdown, LinkButton } from '../primitives';
import { MenuItems } from './MenuItems';
import { useNativeBack } from '../providers/NasimContext';
import { useAnnouncePageHeading } from '../providers/pageHeading';

const pageHeader = tv({
  slots: {
    root: 'flex flex-wrap items-start gap-3',
    // The way back and the title share one box, so a long title never sends the arrow to a row alone.
    lead: 'flex min-w-0 flex-[1_1_16rem] items-start gap-3',
    text: 'flex min-w-0 flex-1 flex-col gap-1',
    title: 'font-bold text-foreground text-balance',
    description: 'text-sm text-muted text-pretty',
    meta: 'mt-1 flex flex-wrap items-center gap-2 text-xs text-muted',
    // max-w-full lets a long row of buttons wrap inside a phone's width instead of widening the page
    actions: 'flex max-w-full flex-wrap items-center gap-2',
  },
  variants: {
    size: {
      page: { title: 'text-2xl' },
      section: { title: 'text-lg font-semibold' },
    },
    // Under Telegram's own buttons (fullscreen Mini App) or a device notch.
    placement: {
      content: {},
      top: { root: 'px-safe pt-(--nasim-safe-top)' },
    },
    // The way back is 44px tall: the title takes the same height so its line is centred on it.
    back: {
      true: { title: 'flex min-h-11 items-center' },
      false: {},
    },
    // A container: below 32rem of its own width the secondary actions fold into one menu. Only a
    // header with such actions is one: a container has no width of its own, so it takes its
    // parent's (`w-full`), and a parent that sized the header by its content would shrink it to nothing.
    folds: {
      true: { root: '@container w-full' },
      false: {},
    },
  },
  defaultVariants: { size: 'page', placement: 'content', back: false },
});

/** A secondary action of a page: a button on a wide header, an item of the «more» menu on a narrow one. */
export type PageHeaderAction = {
  id: string;
  label: string;
  /** Decorative; the label is the name. */
  icon?: ReactNode;
  /** An address makes it a link. */
  href?: string;
  onPress?: () => void;
  /** `"danger"` tints it, and in the menu puts it last after a separator. */
  tone?: 'danger';
};

type PageHeaderProps = {
  title: string;
  description?: ReactNode;
  /** A small line under the description: a status chip, the last update, the environment. */
  meta?: ReactNode;
  /** Where «بازگشت» leads; omit on top-level pages; not drawn when the host has its own back. */
  backHref?: string;
  /** Buttons at the far end, e.g. a primary action. They stay on screen at every width. */
  actions?: ReactNode;
  /**
   * The page's other actions: buttons before `actions` where there is room, folded into one «more»
   * menu on a narrow header (a phone), so three actions never stack into rows of their own.
   */
  moreActions?: readonly PageHeaderAction[];
  /** Heading level: one h1 per page, h2 for a section header. */
  as?: 'h1' | 'h2' | 'h3';
  size?: 'page' | 'section';
  /** "top" when nothing is above it (clears the safe areas); inside the shell keep "content". */
  placement?: 'content' | 'top';
  className?: string;
};

export function PageHeader({
  title,
  description,
  meta,
  backHref,
  actions,
  moreActions,
  as: Heading = 'h1',
  size,
  placement,
  className,
}: PageHeaderProps) {
  const nativeBack = useNativeBack();
  useAnnouncePageHeading(Heading === 'h1' ? title : undefined);
  const showBack = Boolean(backHref) && !nativeBack;
  const slots = pageHeader({
    size,
    placement,
    back: showBack,
    folds: Boolean(moreActions?.length),
  });
  return (
    <header className={slots.root({ className })}>
      <div className={slots.lead()}>
        {showBack ? (
          <LinkButton
            isIconOnly
            href={backHref ?? '/'}
            variant="ghost"
            size="lg"
            className="size-11 shrink-0"
            aria-label={t.common.back}
          >
            <BackIcon className="rtl:rotate-180" />
          </LinkButton>
        ) : null}
        <div className={slots.text()}>
          <Heading className={slots.title()}>{title}</Heading>
          {description ? (
            <p className={slots.description()}>{description}</p>
          ) : null}
          {meta ? <div className={slots.meta()}>{meta}</div> : null}
        </div>
      </div>
      {actions || moreActions?.length ? (
        <div className={slots.actions()}>
          {moreActions?.length ? <MoreActions items={moreActions} /> : null}
          {actions}
        </div>
      ) : null}
    </header>
  );
}

function MoreActions({ items }: { items: readonly PageHeaderAction[] }) {
  return (
    <>
      {items.map((item) =>
        item.href ? (
          <LinkButton
            key={item.id}
            href={item.href}
            variant={item.tone === 'danger' ? 'danger-soft' : 'secondary'}
            className="@max-lg:hidden"
          >
            {item.icon}
            {item.label}
          </LinkButton>
        ) : (
          <Button
            key={item.id}
            variant={item.tone === 'danger' ? 'danger-soft' : 'secondary'}
            className="@max-lg:hidden"
            onPress={item.onPress}
          >
            {item.icon}
            {item.label}
          </Button>
        ),
      )}
      <Dropdown>
        <Button
          isIconOnly
          variant="secondary"
          aria-label={t.shell.moreActions}
          className="@lg:hidden"
        >
          <MoreIcon />
        </Button>
        <Dropdown.Popover placement="bottom end">
          <Dropdown.Menu
            aria-label={t.shell.moreActions}
            onAction={(key) =>
              items.find((item) => item.id === String(key))?.onPress?.()
            }
          >
            <MenuItems items={items} />
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
    </>
  );
}
