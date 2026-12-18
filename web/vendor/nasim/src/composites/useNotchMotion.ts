'use client';

import { useLayoutEffect, useRef } from 'react';
import {
  dipAt,
  DIP_MS,
  isAtRest,
  NAV_SPRING,
  NOTCH,
  notchBarPath,
  POP_SPRING,
  slotCenter,
  springStep,
  SWAP_MS,
  type Spring,
} from './notchPath';

const clamp = (value: number) => Math.min(1, Math.max(0, value));

type Motion = {
  from: number;
  to: number;
  position: Spring;
  pop: Spring;
  startedAt: number;
  drawnAt: number;
  reduced: boolean;
};

/**
 * Moves the bar's parts to the tab `rest`. Frames are written straight to the DOM (no render per frame), and nothing
 * runs once everything has settled. With reduced motion the notch jumps and the bubble fades in.
 */
export function useNotchMotion(rest: number, count: number) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const slotIcons = useRef<(HTMLElement | null)[]>([]);
  const bubbleIcons = useRef<(HTMLElement | null)[]>([]);
  const motion = useRef<Motion | null>(null);
  const frame = useRef(0);
  // False when the bar is not laid out (hidden from `lg` up): there was nothing to draw.
  const draw = useRef<() => boolean>(() => false);

  // After every render: React has just written the resting values, the frame on screen goes back over them.
  useLayoutEffect(() => {
    const now = performance.now();
    const state = (motion.current ??= {
      from: rest,
      to: rest,
      position: { value: rest, velocity: 0 },
      pop: { value: 1, velocity: 0 },
      startedAt: -DIP_MS,
      drawnAt: now,
      reduced: false,
    });

    if (state.to !== rest) {
      state.reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      state.from = state.to;
      state.to = rest;
      state.startedAt = now;
      state.drawnAt = now;
      state.pop = { value: state.reduced ? 1 : 0.6, velocity: 0 };
      if (state.reduced) state.position = { value: rest, velocity: 0 };
    }

    draw.current = () => {
      const width = box.current?.clientWidth ?? 0;
      if (!width) return false;
      const elapsed = performance.now() - state.startedAt;
      const position = state.position.value;
      const linear = clamp(elapsed / SWAP_MS);
      const swap = 1 - (1 - linear) ** 2;

      svg.current?.setAttribute(
        'viewBox',
        `0 0 ${width} ${NOTCH.headroom + NOTCH.height}`,
      );
      path.current?.setAttribute(
        'd',
        notchBarPath(width, slotCenter(position, width, count)),
      );
      if (bubble.current) {
        const dip = state.reduced ? 0 : dipAt(elapsed / DIP_MS);
        bubble.current.style.transform = `translate3d(${-position * 100}%, ${dip}px, 0)`;
        bubble.current.style.opacity = String(state.reduced ? swap : 1);
      }
      slotIcons.current.forEach((icon, index) => {
        if (!icon) return;
        // An icon makes way as the notch comes, and grows back as it leaves.
        const distance = (Math.abs(position - index) * width) / count;
        icon.style.transform = `scale(${0.8 + 0.2 * clamp(distance / 40)})`;
        icon.style.opacity = String(clamp(distance / 30));
      });
      bubbleIcons.current.forEach((icon, index) => {
        if (!icon) return;
        const entering = index === state.to;
        icon.style.opacity = String(
          entering
            ? state.from === state.to
              ? 1
              : swap
            : index === state.from && !state.reduced
              ? 1 - swap
              : 0,
        );
        icon.style.transform = `scale(${entering ? state.pop.value : 1})`;
      });
      return true;
    };

    // A hidden bar ends its move at once: the next time it is shown, it is drawn at rest.
    const finish = () => {
      state.position = { value: state.to, velocity: 0 };
      state.pop = { value: 1, velocity: 0 };
      state.startedAt = -DIP_MS;
    };

    const settled = () =>
      performance.now() - state.startedAt >= DIP_MS &&
      isAtRest(state.position, state.to) &&
      isAtRest(state.pop, 1);

    const tick = () => {
      const at = performance.now();
      const seconds = Math.min(0.033, (at - state.drawnAt) / 1000);
      state.drawnAt = at;
      state.position = springStep(
        state.position,
        state.to,
        seconds,
        NAV_SPRING.stiffness,
        NAV_SPRING.damping,
      );
      state.pop = springStep(
        state.pop,
        1,
        seconds,
        POP_SPRING.stiffness,
        POP_SPRING.damping,
      );
      let done = settled();
      if (done) {
        state.position = { value: state.to, velocity: 0 };
        state.pop = { value: 1, velocity: 0 };
      }
      if (!draw.current()) {
        finish();
        done = true;
      }
      frame.current = done ? 0 : requestAnimationFrame(tick);
    };

    if (!draw.current()) finish();
    if (!frame.current && !settled())
      frame.current = requestAnimationFrame(tick);
  });

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => draw.current());
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []);

  return { box, svg, path, bubble, slotIcons, bubbleIcons };
}
