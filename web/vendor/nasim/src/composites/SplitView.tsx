'use client';

import {
  createContext,
  type ReactNode,
  type RefObject,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { tv } from 'tailwind-variants';
import { useRegisterOverlay } from '../providers/overlays';
import { t } from '../strings';
import { EmptyState } from './EmptyState';
import { SidePanel } from './SidePanel';

const split = tv({
  slots: {
    // Before the first measure (the server's render) the frame takes AppShell's bar and padding from the
    // variables it publishes; elsewhere they fall back to a page's usual 1.5rem.
    root: '@container flex h-[calc(100dvh-var(--nasim-header-height,0px)-var(--nasim-main-pad-top,1.5rem)-var(--nasim-main-pad-bottom,1.5rem))] min-h-80 w-full overflow-hidden rounded-3xl bg-surface shadow-surface',
    list: 'flex min-h-0 w-full min-w-0 flex-col outline-none @2xl:w-72 @2xl:shrink-0 @2xl:border-e @2xl:border-separator @6xl:w-80',
    // A detail of your own scrolls here, so a sticky footer in it (a DecisionBar) keeps to the pane.
    detail:
      'flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain outline-none',
    aside:
      'hidden min-h-0 w-64 shrink-0 flex-col overflow-y-auto overscroll-contain border-s border-separator @4xl:flex @6xl:w-72',
  },
  variants: {
    // One pane at a time below the container's 42rem: the detail once something is chosen.
    hasDetail: {
      true: { list: 'hidden @2xl:flex' },
      false: { detail: 'hidden @2xl:flex' },
    },
  },
});

// The container widths the classes above switch at, in rem: two panes, then the aside beside them.
const TWO_PANES = 42;
const THREE_PANES = 56;
const MIN_HEIGHT = 320;

type Back = { href: string } | { onPress: () => void };

type SplitContextValue = {
  /** Set while the detail covers the list (a narrow frame): the way back to the list. */
  back?: Back;
  /** Set while the aside has no room beside the detail: opens it in a side panel. */
  showAside?: () => void;
  asideLabel: string;
};

const SplitContext = createContext<SplitContextValue>({
  asideLabel: t.split.details,
});

/**
 * What the split view around a detail offers it: the way back to the list on a phone, and the aside's
 * button when there is no room for it. A detail of your own draws them in its header; `Conversation`
 * already does.
 */
export function useSplitView(): SplitContextValue {
  return use(SplitContext);
}

type SplitViewProps = {
  /** The list pane: a `ConversationList`, a toolbar above a list. It scrolls on its own. */
  list: ReactNode;
  /** The chosen item, a `Conversation`; nothing while none is chosen (a phone then shows the list). */
  detail?: ReactNode;
  /**
   * A narrow third pane about the chosen item (the customer, the order). Beside the detail where there
   * is room; elsewhere behind a button in the detail's header that opens it in a side panel.
   */
  aside?: ReactNode;
  /** Names the aside, its panel and its button. @default «جزئیات» */
  asideLabel?: string;
  /**
   * The selection is in the address (`/tickets/42`): the link back to the list. The browser's Back
   * already works.
   */
  backHref?: string;
  /**
   * The selection is in state: clears it. On a phone the opened detail is a step in the history, so the
   * browser's Back and the host's (Telegram's) close it first.
   */
  onBack?: () => void;
  /** The detail pane while nothing is chosen, from 42rem up; defaults to a quiet «موردی انتخاب نشده». */
  placeholder?: ReactNode;
};

function rootRem() {
  return (
    Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  );
}

// The frame takes the rest of the window below where it starts, less the padding of everything around
// it (AppShell's main, a tab bar's room), so the page never scrolls and each pane does. The visual
// viewport is the window minus a phone's keyboard, so the composer stays above it.
// ponytail: it assumes nothing follows it on the page; content under the frame scrolls the page.
function useFrame(ref: RefObject<HTMLDivElement | null>) {
  const [height, setHeight] = useState<number>();
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const measure = () => {
      // Times its scale: a pinch zoom shrinks the visual viewport too, and must not cut the frame.
      const visual = window.visualViewport;
      const viewport = visual
        ? visual.height * visual.scale
        : window.innerHeight;
      const top = frame.getBoundingClientRect().top + window.scrollY;
      let below = 0;
      for (
        let node = frame.parentElement;
        node && node !== document.documentElement;
        node = node.parentElement
      ) {
        const style = getComputedStyle(node);
        below +=
          Number.parseFloat(style.paddingBottom) +
          Number.parseFloat(style.borderBottomWidth);
      }
      setHeight(Math.max(MIN_HEIGHT, Math.floor(viewport - top - below)));
      setWidth(frame.getBoundingClientRect().width / rootRem());
    };
    measure();
    // The body changes size when a banner appears above or a bar below: the frame follows.
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    observer.observe(frame);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [ref]);
  return { height, width };
}

const MARK = 'nasimSplitDetail';

// The detail over the list is one step of the history: Back pops it instead of leaving the page. An
// entry of our own with the same address, marked so the router's entries are told apart.
function useHistoryStep(isOn: boolean, onBack: (() => void) | undefined) {
  const back = useEffectEvent(() => onBack?.());
  useEffect(() => {
    if (!isOn) return;
    if (!window.history.state?.[MARK])
      window.history.pushState({ ...window.history.state, [MARK]: true }, '');
    let popped = false;
    const onPop = (event: PopStateEvent) => {
      if (event.state?.[MARK]) return;
      popped = true;
      back();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // Closed from the page (its back button): take our entry off, unless a navigation replaced it.
      if (!popped && window.history.state?.[MARK]) window.history.back();
    };
  }, [isOn]);
  // A mark left from before (a reload on the detail, a link followed from it) would make the next
  // opening skip its own entry, and Back leave the page: nothing covers the list on mount.
  useEffect(() => {
    const state = window.history.state;
    if (!state?.[MARK]) return;
    const { [MARK]: _mark, ...rest } = state;
    window.history.replaceState(rest, '');
  }, []);
}

// Opening the detail over the list, or going back, hides the pane that held the focus: it moves to the
// one shown (the detail, or the list's chosen row), never away from anywhere else.
function useFocusFollows(
  isCovering: boolean,
  isMeasured: boolean,
  list: RefObject<HTMLDivElement | null>,
  detail: RefObject<HTMLDivElement | null>,
) {
  const was = useRef<boolean | null>(null);
  // Where the person last was in the list: Back clears the selection, so by then no row is marked.
  const origin = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const pane = list.current;
    if (!pane) return;
    const note = (event: FocusEvent) => {
      if (event.target !== pane) origin.current = event.target as HTMLElement;
    };
    pane.addEventListener('focusin', note);
    return () => pane.removeEventListener('focusin', note);
  }, [list]);
  useEffect(() => {
    if (!isMeasured) return;
    const before = was.current;
    was.current = isCovering;
    if (before === null || before === isCovering) return;
    const hidden = isCovering ? list.current : detail.current;
    // Still drawn (the frame widened to two panes): nothing was hidden, so a reply being typed keeps
    // the focus.
    if (hidden && hidden.getClientRects().length > 0) return;
    const active = document.activeElement;
    if (active && active !== document.body && !hidden?.contains(active)) return;
    if (isCovering) detail.current?.focus();
    else
      (
        (origin.current?.isConnected ? origin.current : null) ??
        list.current?.querySelector<HTMLElement>('[aria-selected="true"]') ??
        list.current
      )?.focus();
  }, [isCovering, isMeasured, list, detail]);
}

/**
 * A list and the chosen item side by side, with an optional narrow pane about it; one pane at a time on
 * a phone. It fills the window below where it starts: the page never scrolls, each pane does.
 */
export function SplitView({
  list,
  detail,
  aside,
  asideLabel = t.split.details,
  backHref,
  onBack,
  placeholder,
}: SplitViewProps) {
  const frame = useRef<HTMLDivElement>(null);
  const { height, width } = useFrame(frame);
  const hasDetail = detail != null && detail !== false;
  // Unmeasured (the server, the first frame) is neither: no history step is pushed on a desktop's load.
  const isStacked = width > 0 && width < TWO_PANES;
  const asideBeside = width === 0 || width >= THREE_PANES;
  const isCovering = isStacked && hasDetail;
  const [asideOpen, setAsideOpen] = useState(false);
  if (asideOpen && (asideBeside || !hasDetail)) setAsideOpen(false);

  const stepBack = isCovering && !backHref ? onBack : undefined;
  useHistoryStep(Boolean(stepBack), stepBack);
  // A step, not a layer: it answers Back, and a refresh timer keeps running while the detail is read.
  useRegisterOverlay(Boolean(stepBack), () => stepBack?.(), true);
  const listPane = useRef<HTMLDivElement>(null);
  const detailPane = useRef<HTMLDivElement>(null);
  useFocusFollows(isCovering, width > 0, listPane, detailPane);

  const slots = split({ hasDetail });
  const value: SplitContextValue = {
    back: isCovering
      ? backHref
        ? { href: backHref }
        : onBack
          ? { onPress: onBack }
          : undefined
      : undefined,
    showAside:
      aside && hasDetail && !asideBeside ? () => setAsideOpen(true) : undefined,
    asideLabel,
  };

  return (
    <SplitContext value={value}>
      <div
        ref={frame}
        data-slot="split-view"
        className={slots.root()}
        style={height ? { height } : undefined}
      >
        <div
          ref={listPane}
          tabIndex={-1}
          data-slot="split-list"
          className={slots.list()}
        >
          {list}
        </div>
        <div
          ref={detailPane}
          tabIndex={-1}
          data-slot="split-detail"
          className={slots.detail()}
        >
          {hasDetail
            ? detail
            : (placeholder ?? (
                <div className="m-auto">
                  <EmptyState
                    title={t.split.nothingChosen}
                    description={t.split.chooseOne}
                  />
                </div>
              ))}
        </div>
        {aside && hasDetail ? (
          <aside aria-label={asideLabel} className={slots.aside()}>
            {aside}
          </aside>
        ) : null}
      </div>
      {aside && hasDetail && !asideBeside ? (
        <SidePanel
          isOpen={asideOpen}
          onOpenChange={setAsideOpen}
          title={asideLabel}
          size="sm"
        >
          {aside}
        </SidePanel>
      ) : null}
    </SplitContext>
  );
}
