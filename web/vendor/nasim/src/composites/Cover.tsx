import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';

const cover = tv({
  slots: {
    base: 'relative grid aspect-video place-items-center overflow-hidden bg-linear-to-br from-accent/25 via-accent/12 to-accent/5 text-accent',
    // The kind of thing, on a raised tile over a faint grid of dots: a finished placeholder, not a hole.
    dots: 'nasim-cover-dots pointer-events-none absolute inset-0',
    tile: 'relative grid size-14 place-items-center rounded-2xl bg-surface/85 shadow-surface ring-1 ring-accent/15 [&>svg]:size-7',
  },
});

type CoverProps = {
  /** The picture; none yet or none at all shows the placeholder. */
  src?: string | null | undefined;
  /** The kind of thing it stands for (a category, a product): drawn on the placeholder. */
  icon: ReactNode;
  className?: string;
};

/** A 16:9 picture box that keeps its shape with or without the picture. */
export function Cover({ src, icon, className }: CoverProps) {
  const slots = cover();
  return (
    <div
      aria-hidden={src ? undefined : true}
      className={slots.base({ className })}
    >
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <>
          <span className={slots.dots()} />
          <span className={slots.tile()}>{icon}</span>
        </>
      )}
    </div>
  );
}
