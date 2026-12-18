'use client';

import { Link as HeroLink, type LinkProps } from '@heroui/react';
import { t } from '../strings';

// A full address (a scheme of the web or `//host`) is another site; `mailto:` and `tel:` open an app
// and say so in their words. ponytail: an absolute address to this same site is marked too.
const AWAY = /^(https?:)?\/\//i;

function NasimLink({ children, target, rel, ...props }: LinkProps) {
  const href = typeof props.href === 'string' ? props.href : undefined;
  const isAway = href !== undefined && AWAY.test(href);
  const isNewTab = target === '_blank';
  const note = [isAway && t.shell.linkAway, isNewTab && t.shell.linkNewTab]
    .filter(Boolean)
    .join('، ');
  return (
    <HeroLink
      {...props}
      target={target}
      rel={rel ?? (isNewTab ? 'noopener noreferrer' : undefined)}
    >
      {(state) => (
        <>
          {typeof children === 'function' ? children(state) : children}
          {note ? (
            <>
              {/* The arrow points up and away from the text: to the right left to right, to the left
                  right to left. */}
              <HeroLink.Icon aria-hidden className="nasim-away-mark" />
              <span className="sr-only"> ({note})</span>
            </>
          ) : null}
        </>
      )}
    </HeroLink>
  );
}

/**
 * HeroUI's link. One to another site, or one that opens a new tab, says so by itself: a small arrow
 * after its words and the same in words for a screen reader.
 */
export const Link = Object.assign(NasimLink, { Icon: HeroLink.Icon });
