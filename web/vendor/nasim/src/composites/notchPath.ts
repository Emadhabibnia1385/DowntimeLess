// The shape and motion of AppShell's notch tab bar: a floating bar with a notch in its top edge and a
// bubble over one tab. Pure, in pixels; the page is right to left, so slot 0 is on the right.

export const NOTCH = {
  /** Room above the bar for the bubble's glow. */
  headroom: 24,
  height: 64,
  radius: 24,
  bubble: 52,
  /** The bubble's centre below the bar's top edge, so it rises 12px above the bar. */
  bubbleBelowTop: 14,
  notchWidth: 72,
  notchDepth: 46,
  /** The flat-to-curved run on either side of the notch. */
  shoulder: 14,
  glow: 88,
  glowDrop: 6,
  /** An inactive icon's centre below the bar's top edge. */
  iconBelowTop: 38,
  icon: 24,
  /** The bar's width on a 375px phone: what the server draws until the real width is measured. */
  nominalWidth: 343,
} as const;

/** The nav spring (the notch's slide) and the press spring (the icon's pop), mass 1. */
export const NAV_SPRING = { stiffness: 380, damping: 30 } as const;
export const POP_SPRING = { stiffness: 500, damping: 28 } as const;
export const DIP_MS = 420;
export const SWAP_MS = 150;

/** The tab the bubble rests on: the one on screen, else the middle one. */
export function restingSlot(current: readonly boolean[]) {
  const index = current.indexOf(true);
  return index >= 0 ? index : Math.floor(current.length / 2);
}

/** The x of the centre of the slot at `position` (fractional while moving). */
export function slotCenter(position: number, width: number, count: number) {
  return width - ((position + 0.5) * width) / count;
}

type Point = { x: number; y: number };

function bezier(t: number, a: Point, b: Point, c: Point, d: Point): Point {
  const u = 1 - t;
  const at = (axis: 'x' | 'y') =>
    u * u * u * a[axis] +
    3 * u * u * t * b[axis] +
    3 * u * t * t * c[axis] +
    t * t * t * d[axis];
  return { x: at('x'), y: at('y') };
}

/** One wall of the notch, from the shoulder (x = -half - shoulder, flat) to the bottom (x = 0, flat). */
const WALL: readonly Point[] = (() => {
  const half = NOTCH.notchWidth / 2;
  const { notchDepth: depth, shoulder } = NOTCH;
  const steps = 64;
  return Array.from({ length: steps + 1 }, (_, step) =>
    bezier(
      step / steps,
      { x: -half - shoulder, y: 0 },
      { x: -half, y: 0 },
      { x: -half + 2, y: depth },
      { x: 0, y: depth },
    ),
  );
})();

/** How deep the notch is `offset` pixels away from its centre (both walls are the same). */
function notchDepthAt(offset: number) {
  const x = -Math.abs(offset);
  const next = WALL.findIndex((point) => point.x >= x);
  if (next <= 0) return next === 0 ? 0 : NOTCH.notchDepth;
  const from = WALL[next - 1]!;
  const to = WALL[next]!;
  return from.y + ((x - from.x) / (to.x - from.x || 1)) * (to.y - from.y);
}

/** How far the rounded corner pulls the edge in at `x`. */
function cornerInset(x: number, width: number) {
  const { radius } = NOTCH;
  const fromEnd = Math.min(x, width - x);
  if (fromEnd >= radius) return 0;
  return radius - Math.sqrt(radius * radius - (radius - fromEnd) ** 2);
}

/** The y of the bar's top edge at `x`: the rounded rectangle with the notch around `center` cut out of it. */
export function barTop(x: number, width: number, center: number) {
  const { headroom, height } = NOTCH;
  const corner = cornerInset(x, width);
  // Never below the bar's bottom edge, which is round at the same corners.
  return (
    headroom +
    Math.min(
      Math.max(corner, notchDepthAt(x - center)),
      height - Math.max(corner, 0),
    )
  );
}

const round = (value: number) => Math.round(value * 100) / 100;

/** The bar's outline as an SVG path, `width` wide, with the notch around `center`. */
export function notchBarPath(width: number, center: number) {
  const { headroom, height, radius } = NOTCH;
  const bottom = headroom + height;
  const xs = new Set<number>([width]);
  for (let x = 0; x < width; x += 2) xs.add(x);
  // The corners are steep near their ends: points evenly along the arc, not along x.
  for (let step = 0; step <= 12; step += 1) {
    const x = round(radius * (1 - Math.cos((step / 12) * (Math.PI / 2))));
    xs.add(x);
    xs.add(round(width - x));
  }
  const top = [...xs]
    .sort((a, b) => a - b)
    .map((x) => `${round(x)} ${round(barTop(x, width, center))}`);
  return (
    `M${top.join('L')}` +
    `L${width} ${bottom - radius}A${radius} ${radius} 0 0 1 ${width - radius} ${bottom}` +
    `L${radius} ${bottom}A${radius} ${radius} 0 0 1 0 ${bottom - radius}Z`
  );
}

/** How far below its rest the bubble is, at progress `k` of a move: sinks 10px, then rises back faster. */
export function dipAt(k: number) {
  if (k <= 0 || k >= 1) return 0;
  const sink = 10 * Math.sin(k * Math.PI);
  return k < 0.5 ? sink : sink - 4 * Math.sin((k - 0.5) * 2 * Math.PI);
}

export type Spring = { value: number; velocity: number };

/** The spring after `seconds`, in small steps so a slow frame cannot make it blow up. */
export function springStep(
  spring: Spring,
  target: number,
  seconds: number,
  stiffness: number,
  damping: number,
): Spring {
  const steps = Math.max(1, Math.ceil(seconds * 240));
  const step = seconds / steps;
  let { value, velocity } = spring;
  for (let i = 0; i < steps; i += 1) {
    velocity += (-stiffness * (value - target) - damping * velocity) * step;
    value += velocity * step;
  }
  return { value, velocity };
}

/** Close enough, and slow enough, to stop drawing. */
export function isAtRest(spring: Spring, target: number) {
  return (
    Math.abs(spring.value - target) < 0.001 && Math.abs(spring.velocity) < 0.01
  );
}
