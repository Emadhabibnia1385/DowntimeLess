// A table's header that stays in view while the PAGE scrolls (audit S30). Native `position: sticky` cannot:
// the table scrolls sideways in its own box, and a box that scrolls one way is the sticky ancestor both
// ways, so the header stuck to that box and scrolled away with the page. Instead the header is moved down
// by the part of the table that has gone above the page's top line (under its app bar: the scroller's own
// `scroll-padding-top`, which AppShell sets), and moves along sideways with the columns as it always did.
// The frame wears `data-stuck` while it is moved, so the stylesheet can draw its edge (the Google guide
// «state-aware sticky headers»; its scroll-state query cannot see this kind of stuck).

function scrollParent(node: HTMLElement): HTMLElement | null {
  for (
    let parent = node.parentElement;
    parent && parent !== document.body && parent !== document.documentElement;
    parent = parent.parentElement
  ) {
    const { overflowY } = getComputedStyle(parent);
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      parent.scrollHeight > parent.clientHeight
    )
      return parent;
  }
  return null;
}

const padding = (element: Element) =>
  Number.parseFloat(getComputedStyle(element).scrollPaddingTop) || 0;

/** How far the header moves: the table's part above the line, never past its last row. Pure. */
export function headerShift(
  line: number,
  tableTop: number,
  tableHeight: number,
  headHeight: number,
): number {
  return Math.max(0, Math.min(line - tableTop, tableHeight - 2 * headHeight));
}

/**
 * A ref callback for the box around DataTable's scroller (the edges box). A table with a height of its
 * own (`data-tall`) keeps its native sticky header; the box only says whether it is stuck.
 */
export function watchStickyHeader(frame: HTMLElement | null) {
  if (!frame) return;
  let frameId = 0;
  const update = () => {
    frameId = 0;
    const table = frame.querySelector('table');
    const head = table?.querySelector('thead');
    if (!table || !head) return;
    const own = frame.firstElementChild;
    if (frame.hasAttribute('data-tall') && own instanceof HTMLElement) {
      frame.toggleAttribute('data-stuck', own.scrollTop > 0);
      return;
    }
    const scroller = scrollParent(frame);
    const line = scroller
      ? scroller.getBoundingClientRect().top + padding(scroller)
      : padding(document.documentElement);
    const rect = table.getBoundingClientRect();
    const shift = headerShift(
      line,
      rect.top,
      rect.height,
      head.getBoundingClientRect().height,
    );
    head.style.transform = shift > 0 ? `translateY(${shift}px)` : '';
    frame.toggleAttribute('data-stuck', shift > 0);
  };
  const schedule = () => {
    if (!frameId) frameId = requestAnimationFrame(update);
  };
  // Capture hears every scroller of the page, whichever one holds the table.
  document.addEventListener('scroll', schedule, {
    capture: true,
    passive: true,
  });
  window.addEventListener('resize', schedule, { passive: true });
  const sizes = new ResizeObserver(schedule);
  sizes.observe(frame);
  schedule();
  return () => {
    cancelAnimationFrame(frameId);
    document.removeEventListener('scroll', schedule, { capture: true });
    window.removeEventListener('resize', schedule);
    sizes.disconnect();
  };
}
