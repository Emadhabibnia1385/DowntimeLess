'use client';

import { Drawer, Modal as HeroModal } from '@heroui/react';
import {
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { tv } from 'tailwind-variants';
import { LayerDepth, useLayer } from '../providers/overlays';
import { useIsNarrow } from './useIsNarrow';

// One frame for every dialog and sheet: the title, a description that describes the dialog, a named close
// button, safe-area insets, a body that is a keyboard stop only when it scrolls, and a footer that stays in
// view. Each face (Modal, BottomSheet, SidePanel, FormDialog) chooses only where it sits.
export const overlay = tv({
  slots: {
    container: '',
    dialog: '',
    // The close button sits on the title's row, at its end, on every face: a phone sheet, a centred
    // dialog and a side panel share one header (audit O7). The title keeps clear of it.
    header: 'relative gap-1 pe-10',
    close: 'absolute end-0 top-0',
    // A scrolling region must be keyboard-reachable; the ring is inside so the edge cannot clip it.
    body: 'overscroll-contain rounded-lg focus-visible:-outline-offset-2',
    description: 'text-sm text-muted text-pretty',
    // On a phone every face ends the same way (audit O7): the buttons share the width at the bottom of
    // the sheet, the cancel first and the main action last, at the end; more than fit wrap. A
    // BottomSheet stacks them instead, its choices often being long sentences.
    footer: 'gap-2 empty:hidden max-sm:flex-wrap max-sm:[&>.button]:flex-1',
    // The bar is decorative; on a touch screen the area a finger grabs is 44px tall.
    handle: 'pointer-coarse:min-h-11',
    sheet: '',
  },
  variants: {
    placement: {
      // A centred dialog from `sm` up, a sheet along the bottom edge below it: HeroUI's own `auto`
      // placement, so one element serves both and nothing remounts when a phone turns. The height
      // is a share of the visual viewport, which shrinks when the on-screen keyboard opens.
      responsive: {
        container:
          'max-sm:px-0 max-sm:pb-0 max-sm:pt-[max(1rem,var(--nasim-safe-top))] sm:pt-[max(2.5rem,var(--nasim-safe-top))] sm:pb-[max(2.5rem,var(--nasim-safe-bottom))]',
        dialog:
          'max-sm:max-h-[min(85%,var(--tg-viewport-stable-height,100%))] max-sm:max-w-none max-sm:rounded-b-none max-sm:pr-[max(1.5rem,var(--nasim-safe-right))] max-sm:pb-[max(1.5rem,var(--nasim-safe-bottom))] max-sm:pl-[max(1.5rem,var(--nasim-safe-left))]',
      },
      center: {
        container:
          'pt-[max(1rem,var(--nasim-safe-top))] pb-[max(1rem,var(--nasim-safe-bottom))] sm:pt-[max(2.5rem,var(--nasim-safe-top))] sm:pb-[max(2.5rem,var(--nasim-safe-bottom))]',
      },
      // In Telegram the visible height is --tg-viewport-stable-height; the sheet clears the bottom bars.
      bottom: {
        dialog:
          'mx-auto max-h-[min(calc(var(--visual-viewport-height,100dvh)*0.85),var(--tg-viewport-stable-height,100dvh))] pr-[max(1.5rem,var(--nasim-safe-right))] pb-[max(1.5rem,var(--nasim-safe-bottom))] pl-[max(1.5rem,var(--nasim-safe-left))]',
        // From sm up a sheet is a centred dialog, as Modal is (audit O13): a 512px slab stuck to the
        // bottom of a laptop put its main button in a far corner. tokens.css centres it; the drag
        // handle is a phone's affordance.
        sheet: 'nasim-sheet sm:max-w-md sm:rounded-3xl sm:p-6',
        handle: 'sm:hidden',
      },
      // The notch is on the docked edge, so only that edge reads its safe-area inset.
      end: {
        dialog:
          'h-full max-w-[calc(100vw-2rem)] overscroll-contain pt-[max(1.5rem,var(--nasim-safe-top))] pb-[max(1.5rem,var(--nasim-safe-bottom))] data-[placement=left]:pl-[max(1.5rem,var(--nasim-safe-left))] data-[placement=right]:pr-[max(1.5rem,var(--nasim-safe-right))]',
      },
    },
    // Named apart from the footer slot: a variant that shares a slot's name styles the base, not the slot.
    footerLayout: {
      // Buttons fill the width on phones, one under the other.
      stacked: {
        footer:
          'flex-col sm:flex-row sm:justify-end [&>.button]:w-full max-sm:[&>.button]:flex-none sm:[&>.button]:w-fit',
      },
      // A panel's actions stand apart from its long body, on a rule; from sm up they keep their width.
      row: {
        footer:
          'border-t border-separator pt-4 [&>.button]:flex-1 sm:justify-end sm:[&>.button]:flex-none',
      },
      plain: {},
    },
  },
});

// A backdrop press is ignored this long after the content changes height: the tapped button moved.
export const SETTLE_MS = 500;

type SheetBodyProps = {
  /** The heading's id: a title of any shape names the body. */
  labelledBy: string;
  quietUntil: RefObject<number>;
  isDrawer: boolean;
  className: string;
  children: ReactNode;
};

// The body is a named, focusable section only when it scrolls, measured on open and on each resize.
function OverlayBody({
  labelledBy,
  quietUntil,
  isDrawer,
  className,
  children,
}: SheetBodyProps) {
  const content = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const inner = content.current;
    const box = inner?.parentElement;
    if (!inner || !box) return;
    let height = -1;
    const measure = () => {
      setScrolls(box.scrollHeight > box.clientHeight + 1);
      if (inner.offsetHeight === height) return;
      height = inner.offsetHeight;
      quietUntil.current = performance.now() + SETTLE_MS;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(inner);
    // A step that swaps its content is seen at once; the resize observer reports a frame later.
    const swaps = new MutationObserver(measure);
    swaps.observe(inner, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      swaps.disconnect();
    };
  }, [quietUntil]);
  const Body = isDrawer ? Drawer.Body : HeroModal.Body;
  return (
    <Body
      render={(props) => <section {...props} />}
      aria-labelledby={scrolls ? labelledBy : undefined}
      tabIndex={scrolls ? 0 : undefined}
      className={className}
    >
      <div ref={content}>{children}</div>
    </Body>
  );
}

export type OverlayProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  closeLabel: string;
  isDismissable?: boolean;
  isBusy?: boolean;
  /** `left`/`right` are the inline end, resolved by SidePanel from the reading direction. */
  placement: 'responsive' | 'center' | 'bottom' | 'left' | 'right';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  footerLayout?: 'stacked' | 'row' | 'plain';
  className?: string;
  dialogClassName?: string;
};

export function Overlay({
  isOpen,
  onOpenChange,
  title,
  description,
  children,
  footer,
  closeLabel,
  isDismissable,
  isBusy,
  placement,
  size = 'md',
  footerLayout = 'plain',
  className,
  dialogClassName,
}: OverlayProps) {
  const quietUntil = useRef(0);
  const narrow = useIsNarrow('sm');
  const descriptionId = useId();
  const titleId = useId();
  const {
    rules,
    depth,
    overlay: layer,
  } = useLayer({
    isOpen,
    onOpenChange,
    isDismissable,
    isBusy,
  });
  const isDrawer = placement !== 'responsive' && placement !== 'center';
  // The responsive Modal is a sheet under 640px (CSS only); the guard follows the same breakpoint.
  const isSheet =
    placement === 'bottom' || (placement === 'responsive' && narrow);
  // A tap that lands where a sheet's button just moved is not meant for the backdrop.
  const sheetGuard = isSheet
    ? () => performance.now() >= quietUntil.current
    : undefined;
  const slots = overlay({
    placement:
      placement === 'left' || placement === 'right' ? 'end' : placement,
    footerLayout,
  });
  const header = (Part: typeof Drawer | typeof HeroModal) => (
    <>
      <Part.Header className={slots.header()}>
        <Part.Heading id={titleId}>{title}</Part.Heading>
        <Part.CloseTrigger
          aria-label={closeLabel}
          isDisabled={!rules.button}
          className={slots.close()}
        />
        {description ? (
          <div id={descriptionId} className={slots.description()}>
            {description}
          </div>
        ) : null}
      </Part.Header>
      <OverlayBody
        labelledBy={titleId}
        quietUntil={quietUntil}
        isDrawer={isDrawer}
        className={slots.body()}
      >
        {children}
      </OverlayBody>
      {footer ? (
        <Part.Footer className={slots.footer()}>{footer}</Part.Footer>
      ) : null}
    </>
  );
  const describedBy = description ? descriptionId : undefined;
  const extra = [dialogClassName, className].filter(Boolean).join(' ');

  if (!isDrawer) {
    return (
      <HeroModal.Backdrop {...layer} shouldCloseOnInteractOutside={sheetGuard}>
        <HeroModal.Container
          size={size}
          placement={placement === 'responsive' ? 'auto' : 'center'}
          className={slots.container()}
        >
          <HeroModal.Dialog
            aria-describedby={describedBy}
            className={slots.dialog({ className: extra })}
          >
            <LayerDepth value={depth}>{header(HeroModal)}</LayerDepth>
          </HeroModal.Dialog>
        </HeroModal.Container>
      </HeroModal.Backdrop>
    );
  }
  return (
    <Drawer.Backdrop {...layer} shouldCloseOnInteractOutside={sheetGuard}>
      <Drawer.Content placement={placement}>
        <Drawer.Dialog
          aria-describedby={describedBy}
          className={`${slots.dialog({ className: extra })} ${slots.sheet()}`}
        >
          <LayerDepth value={depth}>
            {placement === 'bottom' && isDismissable !== false ? (
              <Drawer.Handle className={slots.handle()} />
            ) : null}
            {header(Drawer)}
          </LayerDepth>
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );
}
