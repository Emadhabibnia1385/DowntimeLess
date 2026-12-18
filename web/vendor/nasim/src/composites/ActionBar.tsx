'use client';

import { Separator, Toolbar } from '@heroui/react';
import { createContext, type ReactNode, use, useRef, useState } from 'react';
import { tv } from 'tailwind-variants';
import { CloseIcon } from '../icons';
import { Button } from '../primitives';
import { useRegisterOverlay } from '../providers/overlays';
import { t } from '../strings';

const actionBar = tv({
  slots: {
    // Fixed at the bottom centre, clear of the home indicator, Telegram's bars and a host's tab bar (as
    // the toasts are); it lets the page's presses through around the pill. Closed it is invisible, and
    // `inert` takes it out of the tab order. Only opacity and translate move, and not at all under
    // reduced motion.
    frame:
      'pointer-events-none fixed inset-x-0 bottom-[calc(1rem+max(var(--nasim-safe-bottom),var(--nasim-bottom-bar,0px)))] z-40 flex justify-center px-page transition-[opacity,translate,visibility] duration-200 ease-out motion-reduce:transition-none',
    // HeroUI's toolbar is a grid: its columns keep the width of their words and the pill scrolls. An
    // auto column shrank to a button's 44px minimum on a phone, and «غیرفعال کردن» printed over «حذف».
    pill: 'pointer-events-auto max-w-full auto-cols-max overflow-x-auto',
    count:
      'whitespace-nowrap rounded-full bg-default px-2.5 py-1 text-xs font-medium text-default-foreground tabular-nums',
    action: 'pointer-coarse:h-11 pointer-coarse:min-w-11 whitespace-nowrap',
    actions: '',
    separator: '',
  },
  variants: {
    isOpen: {
      true: { frame: 'visible translate-y-0 opacity-100' },
      false: { frame: 'invisible translate-y-3 opacity-0' },
    },
    // With an icon the words give way to it under 640px; the button keeps a 44px width.
    hasIcon: {
      true: { action: 'max-sm:min-w-11 max-sm:px-0' },
    },
    // showLabels: under 640px the bar takes the screen's width, the count and the clear button share
    // the first line and the actions, each with its words, fill the next ones (audit S23: a row of bare
    // icons was a guess for the person).
    isLabelled: {
      true: {
        frame: 'max-sm:px-3',
        pill: 'max-sm:flex max-sm:w-full max-sm:flex-wrap max-sm:items-center max-sm:gap-1 max-sm:rounded-2xl max-sm:p-2',
        count: 'max-sm:me-auto',
        actions:
          'contents max-sm:order-last max-sm:flex max-sm:basis-full max-sm:flex-wrap max-sm:gap-1',
        action: 'max-sm:flex-1',
        separator: 'max-sm:hidden',
      },
      false: { actions: 'contents' },
    },
  },
});

// The bar tells its actions whether they keep their words on a phone.
const LabelsContext = createContext(false);

type ActionBarProps = {
  /** How many rows are selected: the bar shows while it is above zero. */
  count: number;
  /** The count in words, from the screen's strings («۳ کاربر انتخاب شد»). */
  label: string;
  /** Clears the selection: the clear button, Escape inside the bar and the host's Back button call it. */
  onClear: () => void;
  /** The actions, `ActionBar.Action` or any buttons; the destructive one goes last. */
  children?: ReactNode;
  /**
   * The actions keep their words on a phone: the bar is as wide as the screen and the actions take a
   * line of their own under the count, wrapping when there are many. Without it an action with an icon
   * shows only its icon under 640px.
   * @default false
   */
  showLabels?: boolean;
};

/** The props of `ActionBar.Action`. */
export type ActionBarActionProps = {
  /** The action's words; under 640px, with an icon, they name the button for a screen reader only. */
  label: string;
  /** Drawn before the words; under 640px it is all that shows. */
  icon?: ReactNode;
  /** `"danger"` tints the button. */
  tone?: 'danger';
  /** The button takes no press. */
  isDisabled?: boolean;
  /** Called when the button is pressed. */
  onPress: () => void;
};

function ActionBarAction({
  label,
  icon,
  tone,
  isDisabled,
  onPress,
}: ActionBarActionProps) {
  const isLabelled = use(LabelsContext);
  const slots = actionBar({
    hasIcon: icon !== undefined && !isLabelled,
    isLabelled,
  });
  return (
    <Button
      size="sm"
      variant={tone === 'danger' ? 'danger-soft' : 'ghost'}
      className={slots.action()}
      isDisabled={isDisabled}
      onPress={onPress}
    >
      {icon ? (
        <span aria-hidden className="inline-flex">
          {icon}
        </span>
      ) : null}
      <span className={icon && !isLabelled ? 'max-sm:sr-only' : undefined}>
        {label}
      </span>
    </Button>
  );
}

/**
 * A pill at the bottom centre while rows are selected: the count in words, the actions, a button that
 * clears the selection. It is a layer, so the host's Back button clears the selection too.
 */
export function ActionBar({
  count,
  label,
  onClear,
  children,
  showLabels = false,
}: ActionBarProps) {
  const isOpen = count > 0;
  // The words stay while the bar leaves, instead of turning into «۰ مورد» on the way out.
  const [shown, setShown] = useState(label);
  if (isOpen && label !== shown) setShown(label);
  const before = useRef<HTMLElement | null>(null);
  const slots = actionBar({ isOpen, isLabelled: showLabels });
  // Focus that was in the bar goes back to where it came from, not to the top of the page.
  const clear = () => {
    onClear();
    if (before.current?.isConnected) before.current.focus();
  };
  useRegisterOverlay(isOpen, clear);
  return (
    <>
      <span role="status" className="sr-only">
        {isOpen ? label : ''}
      </span>
      <div
        data-slot="action-bar"
        // tokens.css lifts the toasts above the bar while it is open
        data-open={isOpen || undefined}
        className={slots.frame()}
        aria-hidden={isOpen ? undefined : true}
        inert={!isOpen}
        onFocus={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            before.current = event.relatedTarget as HTMLElement | null;
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') clear();
        }}
      >
        <Toolbar
          isAttached
          aria-label={t.actionBar.label}
          className={slots.pill()}
        >
          <span aria-hidden className={slots.count()}>
            {shown}
          </span>
          {children ? (
            <>
              <Separator className={slots.separator()} />
              <div className={slots.actions()}>
                <LabelsContext value={showLabels}>{children}</LabelsContext>
              </div>
            </>
          ) : null}
          <Separator className={slots.separator()} />
          <Button
            isIconOnly
            size="sm"
            variant="ghost"
            // icon-only buttons size to their icon: 36 wide on touch without this
            className="pointer-coarse:min-w-11"
            aria-label={t.actionBar.clear}
            onPress={clear}
          >
            <CloseIcon />
          </Button>
        </Toolbar>
      </div>
    </>
  );
}

ActionBar.Action = ActionBarAction;
