'use client';

import {
  type UIEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

// Within this of the end the person is reading the latest, and a new message keeps them there.
const AT_END = 48;
// This close to the top, older messages are asked for before the person reaches them.
const NEAR_TOP = 320;

type Options = {
  firstId: string | undefined;
  lastId: string | undefined;
  count: number;
  /** The newest message is the person's own: their send brings them to it wherever they were. */
  lastIsMine: boolean;
  /** Where a message is in the current list, -1 when it is gone: tells new ones from a new thread. */
  indexOf: (id: string) => number;
  /** The row above the messages that loads older ones: its going is a change above the view. */
  hasOlder: boolean;
  onNearTop?: () => void;
};

/**
 * A message log's scroll: it opens at the latest, follows new messages while the person is at the end,
 * stays still and counts them while they read older ones, and keeps what is on screen in place when
 * older messages are put above it. Browsers anchor a scroll only partly (none at the very top, none in
 * Safari before 27), so the prepend is measured here: the height added above is added to the offset.
 */
export function useMessageScroll({
  firstId,
  lastId,
  count,
  lastIsMine,
  indexOf,
  hasOlder,
  onNearTop,
}: Options) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLOListElement>(null);
  const atEnd = useRef(true);
  const seen = useRef({ firstId, lastId, count, hasOlder, height: 0, top: 0 });
  const [unseen, setUnseen] = useState(0);
  // Only a new message at the end is announced: a whole thread swapped in or older ones put above
  // would read every message aloud.
  const [live, setLive] = useState<'polite' | 'off'>('polite');
  const [ids, setIds] = useState({ firstId, lastId });
  if (ids.firstId !== firstId || ids.lastId !== lastId) {
    setIds({ firstId, lastId });
    // New at the end when the old last is still there, before them; a window of the latest messages
    // moves its first too.
    const isAppend =
      ids.lastId !== undefined &&
      ids.lastId !== lastId &&
      indexOf(ids.lastId) >= 0;
    setLive(isAppend ? 'polite' : 'off');
  }

  // Where the view was put at the end: a scroll event that arrives after the content grew under it
  // (a font, a picture) still finds the person here, and is not taken for them scrolling up.
  const pinnedAt = useRef<number | null>(null);
  const toEnd = (element: HTMLElement) => {
    element.scrollTop = element.scrollHeight;
    pinnedAt.current = element.scrollTop;
    atEnd.current = true;
  };

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const before = seen.current;
    const lastAt = before.lastId === undefined ? -1 : indexOf(before.lastId);
    // Another thread only when nothing of the one on screen is left: a server's window of the latest
    // messages drops the first as each new one comes, and that is still the same conversation.
    const isFresh =
      before.count === 0 ||
      (lastAt < 0 &&
        (before.firstId === undefined || indexOf(before.firstId) < 0));
    // Behind the old last: what came. A removed message (a failed one discarded) adds nothing.
    const added = lastAt < 0 ? 0 : count - 1 - lastAt;
    if (isFresh) {
      toEnd(element);
      setUnseen(0);
    } else if (before.lastId !== lastId && added > 0) {
      if (atEnd.current || lastIsMine) {
        toEnd(element);
        setUnseen(0);
      } else setUnseen((n) => n + added);
    } else if (atEnd.current) toEnd(element);
    // Older ones above, or the row that loads them gone: what was on screen stays where it was.
    else if (before.firstId !== firstId || before.hasOlder !== hasOlder)
      element.scrollTop = before.top + (element.scrollHeight - before.height);
    seen.current = {
      firstId,
      lastId,
      count,
      hasOlder,
      height: element.scrollHeight,
      top: element.scrollTop,
    };
    // indexOf is read for the ids above, which are in the inputs; hasOlder is an input for its row.
  }, [firstId, lastId, count, lastIsMine, hasOlder]);

  // A picture that loads, a message that grows: the end stays in view while the person is there.
  useEffect(() => {
    const element = scroller.current;
    const list = content.current;
    if (!element || !list) return;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) toEnd(element);
      seen.current.height = element.scrollHeight;
      seen.current.top = element.scrollTop;
    });
    observer.observe(list);
    observer.observe(element);
    return () => observer.disconnect();
  }, [firstId === undefined]);

  const nearTop = useEffectEvent(() => onNearTop?.());

  const onScroll = ({ currentTarget }: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = currentTarget;
    const isEnd = scrollHeight - scrollTop - clientHeight < AT_END;
    if (
      !isEnd &&
      pinnedAt.current !== null &&
      scrollTop >= pinnedAt.current - 1
    )
      toEnd(currentTarget);
    else {
      atEnd.current = isEnd;
      if (!isEnd) pinnedAt.current = null;
    }
    seen.current.top = scrollTop;
    seen.current.height = scrollHeight;
    if (atEnd.current && unseen > 0) setUnseen(0);
    if (scrollTop < NEAR_TOP) nearTop();
  };

  const jumpToEnd = () => {
    const element = scroller.current;
    if (!element) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollTo({
      top: element.scrollHeight,
      behavior: still ? 'auto' : 'smooth',
    });
    setUnseen(0);
  };

  // Half a screen from the end with nothing new is a button too: the way back after reading far up.
  const [isAway, setAway] = useState(false);
  const onScrollAll = (event: UIEvent<HTMLDivElement>) => {
    onScroll(event);
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    const away = scrollHeight - scrollTop - clientHeight > clientHeight / 2;
    if (away !== isAway) setAway(away);
  };

  return {
    scroller,
    content,
    onScroll: onScrollAll,
    unseen,
    isAway,
    jumpToEnd,
    live,
  };
}
