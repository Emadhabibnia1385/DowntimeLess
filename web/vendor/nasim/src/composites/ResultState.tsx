import {
  type ComponentProps,
  isValidElement,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { tv } from 'tailwind-variants';
import { CheckIcon, ClockIcon, DangerIcon, NeutralIcon } from '../icons';
import { Button, LinkButton } from '../primitives';
import { t } from '../strings';
import { CopyText } from './CopyText';
import { KeyValueList } from './KeyValueList';

const resultState = tv({
  slots: {
    // EmptyState's and ErrorState's frame, a little shorter: it also ends a flow inside a sheet or a dialog.
    root: 'mx-auto flex w-full max-w-sm flex-col items-center gap-2 px-4 py-8 text-center',
    // Their drawn mark too (a soft disc in two fainter rings), in the outcome's tone; tokens.css moves it.
    mark: 'nasim-result-mark mb-4 grid size-16 place-items-center rounded-full [&>svg]:size-8',
    title: 'text-lg font-semibold text-foreground text-balance',
    description: 'max-w-xs text-sm text-muted text-pretty',
    details:
      'mt-4 w-full rounded-2xl bg-surface-secondary px-4 py-3 text-start',
    code: 'mt-2 text-sm text-muted',
    // ErrorState's rule: across a phone one under the other, main first; from sm up side by side.
    actions:
      'mt-4 flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-center [&>*]:w-full sm:[&>*]:w-auto sm:[&>*]:min-w-40',
  },
  variants: {
    status: {
      success: {
        mark: 'bg-success-soft text-success-soft-foreground shadow-[0_0_0_10px_color-mix(in_oklab,var(--success)_8%,transparent),0_0_0_20px_color-mix(in_oklab,var(--success)_4%,transparent)]',
      },
      failure: {
        mark: 'bg-danger-soft text-danger-soft-foreground shadow-[0_0_0_10px_color-mix(in_oklab,var(--danger)_7%,transparent),0_0_0_20px_color-mix(in_oklab,var(--danger)_3%,transparent)]',
      },
      pending: {
        mark: 'bg-warning-soft text-warning-soft-foreground shadow-[0_0_0_10px_color-mix(in_oklab,var(--warning)_9%,transparent),0_0_0_20px_color-mix(in_oklab,var(--warning)_4%,transparent)]',
      },
      cancelled: {
        mark: 'bg-default text-default-foreground shadow-[0_0_0_10px_color-mix(in_oklab,var(--foreground)_4%,transparent),0_0_0_20px_color-mix(in_oklab,var(--foreground)_2%,transparent)]',
      },
    },
  },
});

const MARKS = {
  success: CheckIcon,
  failure: DangerIcon,
  pending: ClockIcon,
  cancelled: NeutralIcon,
} as const;

type Action =
  | ReactElement
  | ({ label: string } & ({ href: string } | { onPress: () => void }));

type ResultStateProps = {
  /** How the action ended: the mark, its tone, and whether a screen reader is told at once (failure). */
  status: 'success' | 'failure' | 'pending' | 'cancelled';
  /** What happened, in the screen's words: «پرداخت انجام شد». */
  title: string;
  /** One or two sentences: what it means and what comes next. */
  description?: ReactNode;
  /** A short receipt under the words: KeyValueList's rows (the amount, the date, the reference). */
  details?: ComponentProps<typeof KeyValueList>['items'];
  /** A tracking code, shown left to right with a button that copies it. */
  code?: string;
  /** Names the code; defaults to «کد پیگیری». */
  codeLabel?: string;
  /** The way on: a link into the app, a handler, or your own element. Drawn as the main button. */
  action?: Action;
  /** A second way (the receipt, the list): drawn quieter, after the main one. */
  secondaryAction?: Action;
  /** Replaces the status's mark. */
  icon?: ReactNode;
  /** Heading level: "h1" when the result is the whole page, "h2" (default) inside one or in a dialog. */
  as?: 'h1' | 'h2';
  /** A ref to the title, which takes focus when a flow swaps this result in. */
  titleRef?: Ref<HTMLHeadingElement>;
};

// The end of an action as one view: a toned mark, the words, an optional receipt and code, two ways on.
// One family with EmptyState and ErrorState (same frame, same mark, same buttons), so a page, a Modal and a
// BottomSheet end alike. Server-renderable with `href` actions; a handler needs a client caller.
export function ResultState({
  status,
  title,
  description,
  details,
  code,
  codeLabel = t.state.trackingCode,
  action,
  secondaryAction,
  icon,
  as: Heading = 'h2',
  titleRef,
}: ResultStateProps) {
  const slots = resultState({ status });
  const Mark = MARKS[status];
  return (
    <div className={slots.root()} data-status={status}>
      <span aria-hidden className={slots.mark()} data-status={status}>
        {icon ?? <Mark />}
      </span>
      {/* The words are the news: a failure interrupts, any other outcome is said when the reader is free. */}
      <div
        role={status === 'failure' ? 'alert' : 'status'}
        className="contents"
      >
        <Heading
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          className={slots.title()}
        >
          {title}
        </Heading>
        {description ? (
          <p className={slots.description()}>{description}</p>
        ) : null}
      </div>
      {details?.some(Boolean) ? (
        <div className={slots.details()}>
          <KeyValueList items={details} />
        </div>
      ) : null}
      {code ? (
        <p className={slots.code()}>
          {codeLabel}: <CopyText value={code} label={codeLabel} isLtr />
        </p>
      ) : null}
      {action || secondaryAction ? (
        <div className={slots.actions()}>
          {action ? <ActionButton action={action} variant="primary" /> : null}
          {secondaryAction ? (
            <ActionButton action={secondaryAction} variant="secondary" />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ActionButton({
  action,
  variant,
}: {
  action: Action;
  variant: 'primary' | 'secondary';
}) {
  if (isValidElement(action)) return action;
  if ('href' in action)
    return (
      <LinkButton href={action.href} size="lg" variant={variant}>
        {action.label}
      </LinkButton>
    );
  return (
    <Button size="lg" variant={variant} onPress={action.onPress}>
      {action.label}
    </Button>
  );
}
