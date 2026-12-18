'use client';

import { Link } from 'react-aria-components';
import { tv } from 'tailwind-variants';
import { useBottomBar } from '../providers/bottomBar';
import type { AppShellTabItem } from './AppShell';
import { NOTCH, notchBarPath, restingSlot, slotCenter } from './notchPath';
import { useNotchMotion } from './useNotchMotion';

const notch = tv({
  slots: {
    root: 'pointer-events-none fixed inset-x-0 bottom-0 z-20 px-safe pb-[calc(var(--nasim-safe-bottom)+0.75rem)] lg:hidden',
    box: 'relative mx-auto h-[88px] max-w-lg',
    // The geometry is drawn right to left (notchPath); a left-to-right page mirrors the shape and the
    // bubble (`scale`, which composes with the motion's inline `transform`), so slot 0 is on the left.
    shape: 'absolute inset-0 size-full overflow-visible ltr:-scale-x-100',
    // One slot wide, on the first slot (the right one); moved by its own width per slot.
    bubble:
      'absolute top-0 right-0 h-full ltr:right-auto ltr:left-0 ltr:-scale-x-100',
    glow: 'absolute top-0 left-1/2 size-[88px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_closest-side,color-mix(in_oklab,var(--accent)_55%,transparent),transparent)]',
    // Turned back in a left-to-right page, so the icon inside the mirrored bubble reads as itself.
    disc: 'absolute top-3 left-1/2 grid size-[52px] -translate-x-1/2 place-items-center rounded-full bg-accent text-accent-foreground ltr:-scale-x-100',
    list: 'pointer-events-auto absolute inset-x-0 top-6 flex h-16',
    link: 'group relative flex size-full justify-center rounded-2xl text-muted no-underline outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus',
    icon: 'absolute top-[26px] grid size-6 place-items-center',
    press:
      'grid place-items-center [&>svg]:size-6 transition-[scale] duration-100 group-data-pressed:scale-90 motion-reduce:transition-none',
  },
  variants: {
    // The tab under the bubble takes taps on the part of it that rises above the bar, too.
    isResting: {
      true: {
        link: 'before:absolute before:inset-x-0 before:-top-3 before:h-3',
      },
    },
  },
});

// The floating tab bar: icons only, each named for a screen reader, with a bubble that slides along a
// notch to the page on screen and rests on the middle tab on a page of none.
export function NotchTabBar({
  label,
  tabs,
}: {
  label: string;
  tabs: AppShellTabItem[];
}) {
  const bar = useBottomBar<HTMLElement>();
  const count = tabs.length;
  const rest = restingSlot(tabs.map((tab) => Boolean(tab.isCurrent)));
  const { box, svg, path, bubble, slotIcons, bubbleIcons } = useNotchMotion(
    rest,
    count,
  );
  const { nominalWidth, headroom, height } = NOTCH;
  const slots = notch();
  return (
    <nav
      ref={bar}
      aria-label={label}
      data-slot="tab-bar"
      className={slots.root()}
    >
      <div className="px-4">
        <div ref={box} className={slots.box()}>
          <svg
            ref={svg}
            aria-hidden
            viewBox={`0 0 ${nominalWidth} ${headroom + height}`}
            preserveAspectRatio="none"
            className={slots.shape()}
          >
            <path
              ref={path}
              d={notchBarPath(
                nominalWidth,
                slotCenter(rest, nominalWidth, count),
              )}
              className="fill-surface stroke-border"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <div
            ref={bubble}
            aria-hidden
            className={slots.bubble()}
            style={{
              width: `${100 / count}%`,
              transform: `translate3d(${-rest * 100}%, 0px, 0)`,
            }}
          >
            <span className={slots.glow()} />
            <span className={slots.disc()}>
              {tabs.map((tab, index) => (
                <span
                  key={tab.href}
                  ref={(node) => {
                    bubbleIcons.current[index] = node;
                  }}
                  data-slot="notch-bubble-icon"
                  className="col-start-1 row-start-1 grid size-6 place-items-center [&>svg]:size-6"
                  style={{ opacity: index === rest ? 1 : 0 }}
                >
                  {tab.icon}
                </span>
              ))}
            </span>
          </div>

          <ul className={slots.list()}>
            {tabs.map((tab, index) => {
              const own = notch({ isResting: index === rest });
              return (
                <li key={tab.href} className="min-w-0 flex-1">
                  <Link
                    href={tab.href}
                    aria-current={tab.isCurrent ? 'page' : undefined}
                    className={own.link()}
                  >
                    <span
                      ref={(node) => {
                        slotIcons.current[index] = node;
                      }}
                      aria-hidden
                      className={own.icon()}
                      style={{ opacity: index === rest ? 0 : 1 }}
                    >
                      <span className={own.press()}>{tab.icon}</span>
                    </span>
                    <span className="sr-only">{tab.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </nav>
  );
}
