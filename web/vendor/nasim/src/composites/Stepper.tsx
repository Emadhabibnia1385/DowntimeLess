import { tv } from 'tailwind-variants';
import { TickIcon } from '../icons';
import { formatNumber, t } from '../strings';

const stepper = tv({
  slots: {
    root: 'flex flex-col gap-2',
    bar: 'flex',
    // The line to the next step starts at this step's centre: logical, so it runs with the page.
    step: 'relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center not-last:after:absolute not-last:after:start-1/2 not-last:after:top-3.5 not-last:after:h-0.5 not-last:after:w-full not-last:after:bg-default data-[next-reached=true]:after:bg-accent',
    mark: 'relative z-10 grid size-7 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold transition-colors motion-reduce:transition-none [&_svg]:size-4',
    name: 'hidden max-w-full truncate px-1 text-xs sm:block',
    // On a phone the names do not fit under the marks: the sentence says where the person is instead.
    label: 'text-sm text-muted sm:sr-only',
  },
  variants: {
    state: {
      done: {
        mark: 'border-accent bg-accent text-accent-foreground',
        name: 'text-muted',
      },
      current: {
        mark: 'border-accent bg-surface text-accent-soft-foreground ring-4 ring-accent-soft',
        name: 'font-semibold text-foreground',
      },
      next: {
        mark: 'border-field-border bg-surface text-muted',
        name: 'text-muted',
      },
    },
  },
});

type StepperProps = {
  /** The names of the steps, in order («گزینه‌ها», «روش پرداخت», «تأیید»). */
  steps: string[];
  /** The step the person is on, counting from 0. */
  current: number;
};

// Where the person is in a few steps: numbered marks joined by a line for the eye, a tick on each step
// done, and the same in words («مرحله ۲ از ۴») for a screen reader and on a phone. The marks follow the
// reading direction: the first step at the start edge.
export function Stepper({ steps, current }: StepperProps) {
  const slots = stepper();
  return (
    <div className={slots.root()}>
      <ol aria-hidden className={slots.bar()}>
        {steps.map((step, index) => {
          const state =
            index < current ? 'done' : index === current ? 'current' : 'next';
          const parts = stepper({ state });
          return (
            <li
              key={step}
              data-reached={index <= current}
              data-next-reached={index + 1 <= current}
              className={slots.step()}
            >
              <span className={parts.mark()}>
                {state === 'done' ? <TickIcon /> : formatNumber(index + 1)}
              </span>
              <span className={parts.name()}>{step}</span>
            </li>
          );
        })}
      </ol>
      <p className={slots.label()}>
        {t.stepper.position(
          formatNumber(current + 1),
          formatNumber(steps.length),
          steps[current] ?? '',
        )}
      </p>
    </div>
  );
}
