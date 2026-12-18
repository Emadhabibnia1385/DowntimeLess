/**
 * A ref callback for the box around a sideways scroller (its first child): it says on the box which
 * sides hide content (`data-more-start`, `data-more-end`), and the stylesheet draws a fade there.
 * Attributes, not state: a scroll never re-renders what scrolls.
 */
export function watchScrollEdges(box: HTMLElement | null) {
  const scroller = box?.firstElementChild;
  if (!box || !(scroller instanceof HTMLElement)) return;
  const measure = () => {
    const room = scroller.scrollWidth - scroller.clientWidth;
    // Right to left, a browser counts scrollLeft down from 0.
    const gone = Math.abs(scroller.scrollLeft);
    box.toggleAttribute('data-more-start', gone > 1);
    box.toggleAttribute('data-more-end', room - gone > 1);
  };
  const sizes = new ResizeObserver(measure);
  // What scrolls can be swapped whole (a skeleton for the table): the new child is watched too.
  const watch = () => {
    sizes.disconnect();
    sizes.observe(scroller);
    for (const child of Array.from(scroller.children)) sizes.observe(child);
    measure();
  };
  const swaps = new MutationObserver(watch);
  swaps.observe(scroller, { childList: true });
  scroller.addEventListener('scroll', measure, { passive: true });
  watch();
  return () => {
    sizes.disconnect();
    swaps.disconnect();
    scroller.removeEventListener('scroll', measure);
  };
}
