'use client';

import { ListBox, Switch } from '@heroui/react';
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { Link as AriaLink } from 'react-aria-components';
import { tv } from 'tailwind-variants';
import { CheckIcon, DangerIcon, ForwardIcon, InfoIcon } from '../icons';
import { Button, Select, Spinner } from '../primitives';
import { t } from '../strings';
import { ConfirmDialog } from './ConfirmDialog';

const settingRow = tv({
  slots: {
    row: 'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3',
    text: 'flex min-w-0 flex-col gap-1',
    label: 'font-medium text-foreground text-pretty',
    description: 'text-sm text-muted text-pretty',
    reason: 'flex items-start gap-1.5 text-sm text-muted text-pretty',
    control: 'flex min-w-0 items-center justify-end',
    status: 'flex flex-wrap items-center gap-x-2 gap-y-1 text-sm',
    // The row is the link: as wide as the card, its hover reaching the card's edges.
    link: [
      '-mx-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 text-start no-underline outline-none sm:-mx-5 sm:px-5',
      'cursor-pointer transition-colors motion-reduce:transition-none',
      'data-[hovered=true]:bg-default data-[pressed=true]:bg-default',
      'data-[focus-visible=true]:outline-2 data-[focus-visible=true]:-outline-offset-2 data-[focus-visible=true]:outline-focus',
      'data-[disabled=true]:cursor-default data-[disabled=true]:opacity-60',
    ],
    value: 'max-w-40 truncate text-sm text-muted sm:max-w-60',
    chevron: 'size-5 shrink-0 text-muted rtl:rotate-180',
  },
  variants: {
    // A select or a field is too wide to share a phone's line: it drops under its label.
    stacks: {
      true: {
        row: 'max-sm:grid-cols-1',
        control: 'max-sm:justify-stretch max-sm:*:w-full',
      },
    },
  },
});

type Status = 'idle' | 'saving' | 'saved' | 'failed';

// A choice that saves itself: shown at once, the request after it; on a failure the value springs
// back and the row offers the same choice again. The screen's own value wins whenever it changes.
function useInstantSave<V>(value: V, onSave: (value: V) => unknown) {
  // `over` is the screen's value; `confirmed` the one the server holds as far as the row knows (the
  // last save that went through, until the screen's value catches up): a failure goes back to it.
  const [state, setState] = useState({
    shown: value,
    over: value,
    confirmed: value,
    status: 'idle' as Status,
    attempt: value,
    message: undefined as string | undefined,
  });
  let current = state;
  if (!Object.is(state.over, value) && state.status !== 'saving') {
    current = { ...state, shown: value, over: value, confirmed: value };
    setState(current);
  }
  const save = async (next: V) => {
    setState((s) => ({
      ...s,
      shown: next,
      status: 'saving',
      attempt: next,
      message: undefined,
    }));
    try {
      await onSave(next);
      setState((s) => ({ ...s, status: 'saved', confirmed: next }));
    } catch (reason) {
      setState((s) => ({
        ...s,
        shown: s.confirmed,
        status: 'failed',
        message: typeof reason === 'string' ? reason : undefined,
      }));
    }
  };
  // «ذخیره شد» says it and goes; a failure stays until the next choice.
  useEffect(() => {
    if (current.status !== 'saved') return;
    const timer = setTimeout(
      () =>
        setState((s) => (s.status === 'saved' ? { ...s, status: 'idle' } : s)),
      2500,
    );
    return () => clearTimeout(timer);
  }, [current.status]);
  return {
    shown: current.shown,
    status: current.status,
    message: current.message,
    save,
    retry: () => save(current.attempt),
  };
}

// The retry button leaves as the save starts again: the focus goes to the control it saves, not to the
// page.
function retry(control: RefObject<HTMLElement | null>, again: () => unknown) {
  control.current
    ?.querySelector<HTMLElement>('[role="switch"], button')
    ?.focus();
  void again();
}

function RowStatus({
  id,
  status,
  message,
  onRetry,
}: {
  id: string;
  status: Status;
  message?: string;
  onRetry: () => void;
}) {
  const slots = settingRow();
  return (
    <div id={id} role="status" className={slots.status()}>
      {status === 'saving' ? (
        <span className="flex items-center gap-1.5 text-muted">
          <Spinner size="sm" color="current" aria-hidden />
          {t.settings.saving}
        </span>
      ) : status === 'saved' ? (
        <span className="flex items-center gap-1.5 text-success-soft-foreground">
          <CheckIcon aria-hidden className="size-4" />
          {t.settings.saved}
        </span>
      ) : status === 'failed' ? (
        <>
          <span className="flex items-start gap-1.5 text-danger">
            <DangerIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {message ?? t.settings.failed}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="-ms-3 pointer-coarse:h-11"
            onPress={onRetry}
          >
            {t.settings.retry}
          </Button>
        </>
      ) : null}
    </div>
  );
}

type RowBase = {
  /** The setting's name. */
  label: ReactNode;
  /** What it does, in a line under the name. */
  description?: ReactNode;
  /** The row takes no change; `disabledReason` says why. */
  isDisabled?: boolean;
  /** Why the row cannot be changed now («اول درگاه را وصل کنید»), under the description. */
  disabledReason?: ReactNode;
};

// The row's start: its name, its line, why it is off and how its last save went.
function RowText({
  ids,
  label,
  description,
  isDisabled,
  disabledReason,
  status,
  labelFor,
}: RowBase & {
  ids: { label: string; description: string; reason: string };
  status?: ReactNode;
  labelFor?: string;
}) {
  const slots = settingRow();
  const Name = labelFor ? 'label' : 'span';
  return (
    <div className={slots.text()}>
      <Name id={ids.label} htmlFor={labelFor} className={slots.label()}>
        {label}
      </Name>
      {description ? (
        <p id={ids.description} className={slots.description()}>
          {description}
        </p>
      ) : null}
      {isDisabled && disabledReason ? (
        <p id={ids.reason} className={slots.reason()}>
          <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{disabledReason}</span>
        </p>
      ) : null}
      {status}
    </div>
  );
}

function useRowIds(base: RowBase, hasStatus: boolean) {
  const id = useId();
  const ids = {
    label: `${id}-label`,
    description: `${id}-description`,
    reason: `${id}-reason`,
    status: `${id}-status`,
  };
  const describedBy =
    [
      base.description ? ids.description : '',
      base.isDisabled && base.disabledReason ? ids.reason : '',
      hasStatus ? ids.status : '',
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  return { id, ids, describedBy };
}

type SettingRowProps = RowBase & {
  /** The control at the row's end: a button («فرستادن بکاپ»), a chip, a field that names itself. */
  children: ReactNode;
  /** The control drops under the name on a phone (a wide one); a small one stays at the end. */
  stacks?: boolean;
};

/** A settings row: the name and its line at the start, any control at the end. */
export function SettingRow({ children, stacks, ...base }: SettingRowProps) {
  const { ids } = useRowIds(base, false);
  const slots = settingRow({ stacks });
  return (
    <div className={slots.row()}>
      <RowText {...base} ids={ids} />
      <div className={slots.control()}>{children}</div>
    </div>
  );
}

type SettingSwitchProps = RowBase & {
  /** On or off, as the server has it. */
  value: boolean;
  /**
   * Saves the new state; the switch moves at once and the row says saving, saved, or failed with a
   * retry and the switch back where it was. A string it rejects with is shown as the reason.
   */
  onSave: (value: boolean) => unknown;
  /** Ask before turning it on: the question («فروش برای همه باز شود؟»). */
  confirmOn?: string;
  /** Ask before turning it off: the question («ربات خاموش شود؟»). */
  confirmOff?: string;
};

/** An on/off setting that saves the moment it is switched. */
export function SettingSwitch({
  value,
  onSave,
  confirmOn,
  confirmOff,
  ...base
}: SettingSwitchProps) {
  const { id, ids, describedBy } = useRowIds(base, true);
  const saving = useInstantSave(value, onSave);
  const control = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState<boolean | null>(null);
  const slots = settingRow();
  const inputId = `${id}-input`;
  const choose = (next: boolean) => {
    const question = next ? confirmOn : confirmOff;
    if (question) setAsking(next);
    else void saving.save(next);
  };
  return (
    <div className={slots.row()}>
      <RowText
        {...base}
        ids={ids}
        labelFor={inputId}
        status={
          <RowStatus
            id={ids.status}
            status={saving.status}
            message={saving.message}
            onRetry={() => retry(control, saving.retry)}
          />
        }
      />
      <div ref={control} className={slots.control()}>
        <Switch
          id={inputId}
          aria-labelledby={ids.label}
          aria-describedby={describedBy}
          isSelected={saving.shown}
          // read-only while it saves: it keeps the focus, and a second press waits for the first
          isReadOnly={saving.status === 'saving'}
          isDisabled={base.isDisabled}
          onChange={choose}
        >
          <Switch.Content className="min-h-(--nasim-tap-target)">
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch.Content>
        </Switch>
      </div>
      {confirmOn || confirmOff ? (
        <ConfirmDialog
          isOpen={asking !== null}
          onOpenChange={(open) => {
            if (!open) setAsking(null);
          }}
          title={(asking ? confirmOn : confirmOff) ?? ''}
          confirmLabel={asking ? t.settings.turnOn : t.settings.turnOff}
          tone={asking ? 'default' : 'danger'}
          onConfirm={() => {
            const next = asking;
            setAsking(null);
            if (next !== null) void saving.save(next);
          }}
        />
      ) : null}
    </div>
  );
}

/** One choice of a `SettingSelect`. */
export type SettingOption = {
  value: string;
  label: string;
  isDisabled?: boolean;
  /** Choosing it asks first, with this question («فروش بسته شود؟»). */
  confirm?: string;
};

type SettingSelectProps = RowBase & {
  /** The chosen option's value, as the server has it. */
  value: string;
  options: readonly SettingOption[];
  /** Saves the choice; the row shows saving, saved, or failed with the old choice back and a retry. */
  onSave: (value: string) => unknown;
};

/** One of a few choices, saved the moment it is chosen. */
export function SettingSelect({
  value,
  options,
  onSave,
  ...base
}: SettingSelectProps) {
  const { ids, describedBy } = useRowIds(base, true);
  const saving = useInstantSave(value, onSave);
  const control = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState<SettingOption | null>(null);
  const slots = settingRow({ stacks: true });
  const busy = saving.status === 'saving';
  return (
    <div className={slots.row()}>
      <RowText
        {...base}
        ids={ids}
        status={
          <RowStatus
            id={ids.status}
            status={saving.status}
            message={saving.message}
            onRetry={() => retry(control, saving.retry)}
          />
        }
      />
      <div ref={control} className={slots.control()}>
        <Select
          aria-labelledby={ids.label}
          aria-describedby={describedBy}
          className="sm:w-64"
          value={saving.shown}
          isDisabled={base.isDisabled}
          isOpen={busy ? false : undefined}
          disabledKeys={options
            .filter((option) => option.isDisabled)
            .map((option) => option.value)}
          onChange={(key) => {
            if (busy || key === null || String(key) === saving.shown) return;
            const option = options.find((item) => item.value === String(key));
            if (option?.confirm) setAsking(option);
            else void saving.save(String(key));
          }}
        >
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {options.map((option) => (
                <ListBox.Item
                  key={option.value}
                  id={option.value}
                  textValue={option.label}
                >
                  {option.label}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
      </div>
      <ConfirmDialog
        isOpen={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null);
        }}
        title={asking?.confirm ?? ''}
        confirmLabel={t.common.confirm}
        tone="danger"
        onConfirm={() => {
          const option = asking;
          setAsking(null);
          if (option) void saving.save(option.value);
        }}
      />
    </div>
  );
}

type SettingLinkProps = Omit<RowBase, 'disabledReason'> & {
  /** Where the row leads, through NasimApp's router. */
  href: string;
  /** The setting's current value, before the chevron («۳ نفر», «روشن»). */
  value?: ReactNode;
};

/** A setting kept on a page of its own: the row is the link, with the current value and a chevron. */
export function SettingLink({
  href,
  value,
  label,
  description,
  isDisabled,
}: SettingLinkProps) {
  const id = useId();
  const slots = settingRow();
  return (
    <AriaLink
      href={href}
      isDisabled={isDisabled}
      aria-labelledby={`${id}-label${value !== undefined ? ` ${id}-value` : ''}`}
      aria-describedby={description ? `${id}-description` : undefined}
      className={slots.link()}
    >
      <span className={slots.text()}>
        <span id={`${id}-label`} className={slots.label()}>
          {label}
        </span>
        {description ? (
          <span id={`${id}-description`} className={slots.description()}>
            {description}
          </span>
        ) : null}
      </span>
      <span className="flex min-w-0 items-center gap-1">
        {value !== undefined ? (
          <span id={`${id}-value`} className={slots.value()}>
            {value}
          </span>
        ) : null}
        <ForwardIcon aria-hidden className={slots.chevron()} />
      </span>
    </AriaLink>
  );
}
