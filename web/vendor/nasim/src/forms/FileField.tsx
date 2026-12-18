'use client';

import { FileTrigger } from 'react-aria-components/FileTrigger';
import {
  type DragEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { tv } from 'tailwind-variants';
import { CloseIcon, FileIcon, UploadIcon } from '../icons';
import { Button, Spinner } from '../primitives';
import { formatNumber, t } from '../strings';
import { formatFileSize } from '../strings/digits';
import { fieldWords } from '../strings/fields';
import {
  type Binding,
  type FieldProps,
  type FieldState,
  WithBinding,
} from './binding';

const fileField = tv({
  slots: {
    root: 'flex flex-col gap-1',
    label: 'text-sm font-medium text-foreground',
    zone: 'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-field border border-dashed border-field-border bg-field-background px-3 py-2',
    drop: 'flex items-center gap-1.5 text-sm text-muted [&>svg]:size-4',
    help: 'text-[0.8125rem] leading-normal text-muted',
    list: 'flex flex-col gap-1',
    item: 'flex min-h-11 items-center gap-2 rounded-field border border-border px-3 py-1',
    name: 'min-w-0 flex-1 truncate text-sm',
    kind: 'size-5 shrink-0 text-muted',
    size: 'shrink-0 text-xs text-muted tabular-nums',
    picture: 'size-11 shrink-0 rounded-md bg-surface-secondary object-cover',
    rejected: 'text-[0.8125rem] leading-normal text-danger',
    error: 'text-[0.8125rem] leading-normal text-danger',
  },
  variants: {
    isDragging: { true: { zone: 'border-accent bg-accent-soft' } },
    isInvalid: { true: { zone: 'border-danger' } },
  },
});

type FileFieldProps = FieldProps &
  Binding<File[]> & {
    /** MIME types or extensions a person may choose: `['image/*', 'application/pdf', '.csv']`. */
    acceptedTypes?: readonly string[];
    /** The largest file, in bytes. */
    maxSize?: number;
    /** How many files; 1 by default. */
    maxFiles?: number;
    /** The pick button's words; «انتخاب فایل» by default. */
    chooseLabel?: string;
    /** Each chosen picture is shown beside its name. */
    showPreview?: boolean;
    /**
     * Makes each picked file into the one to take, before it is checked: a large photo drawn smaller,
     * say. The button is busy meanwhile; when it throws, the file is checked as picked. The files of a
     * pick are made ready one at a time. Keep it stable, and let it always settle (a time limit of its own
     * around a decoder that can hang): until it does, the field and the picks after it wait.
     * Until it is ready, a one-file field lets go of the file being replaced and a native form is held;
     * a `FormRoot` or an owner holds its submit with `onPreparingChange`.
     */
    transformFile?: (file: File) => File | Promise<File>;
    /** Files are being made ready (true), or none are any more (false). */
    onPreparingChange?: (isPreparing: boolean) => void;
  };

// The chosen picture itself, from the person's device: its address lives only while it is on screen.
function Picture({ file, className }: { file: File; className: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  // Decorative: the file's name is beside it.
  return url ? <img src={url} alt="" className={className} /> : null;
}

// «PNG», «JPG یا PDF»: what a type is called, not its MIME string.
const NAMES: Record<string, string> = {
  'image/*': fieldWords.file.image,
  'image/jpeg': 'JPG',
  'application/pdf': 'PDF',
  'text/plain': 'TXT',
  'application/zip': 'ZIP',
};
function typeName(type: string): string {
  return (
    NAMES[type] ??
    (type.startsWith('.') ? type.slice(1) : (type.split('/').at(-1) ?? type))
  ).toUpperCase();
}
function either(words: string[]): string {
  return words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join('، ')} ${fieldWords.file.or} ${words.at(-1)}`;
}

function accepts(file: File, types: readonly string[] | undefined): boolean {
  if (!types?.length) return true;
  const name = file.name.toLowerCase();
  return types.some((type) =>
    type.startsWith('.')
      ? name.endsWith(type.toLowerCase())
      : type.endsWith('/*')
        ? file.type.startsWith(type.slice(0, -1))
        : file.type === type,
  );
}

type Rejected = { id: string; name: string; reason: string };

// Picked or dropped files, each listed with its size and a remove button; what cannot be taken is listed
// with its reason. No upload here: the value is the chosen `File`s, and the caller uploads them.
export function FileField({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  acceptedTypes,
  maxSize,
  maxFiles = 1,
  chooseLabel = fieldWords.file.choose,
  showPreview,
  transformFile,
  onPreparingChange,
  ...binding
}: FileFieldProps) {
  return (
    <WithBinding<File[]>
      binding={binding as Binding<File[]>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => (
        <Files
          field={field}
          label={label}
          description={description}
          isRequired={isRequired}
          isDisabled={isDisabled}
          isReadOnly={isReadOnly}
          className={className}
          testId={testId}
          acceptedTypes={acceptedTypes}
          maxSize={maxSize}
          maxFiles={maxFiles}
          chooseLabel={chooseLabel}
          showPreview={showPreview}
          transformFile={transformFile}
          onPreparingChange={onPreparingChange}
        />
      )}
    </WithBinding>
  );
}

type FilesProps = Omit<
  FileFieldProps,
  keyof Binding<File[]> | 'onBlur' | 'ref' | 'data-testid' | 'maxFiles'
> & {
  field: FieldState<File[]>;
  maxFiles: number;
  chooseLabel: string;
  testId?: string;
};

function Files({
  field,
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  className,
  testId,
  acceptedTypes,
  maxSize,
  maxFiles,
  chooseLabel,
  showPreview,
  transformFile,
  onPreparingChange,
}: FilesProps) {
  const files = field.value ?? [];
  const id = useId();
  const [rejected, setRejected] = useState<Rejected[]>([]);
  const [isDragging, setDragging] = useState(false);
  // What a native form's check found (nothing chosen, or a file not ready yet): said like any message.
  const [missing, setMissing] = useState<string | null>(null);
  const posted = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  // After a remove button takes its row away, the focus goes to the next one in the same list (or the
  // one before), or to the pick button when the list is empty: never to the page.
  const refocus = useRef<{ list: string; index: number } | null>(null);
  useLayoutEffect(() => {
    const wanted = refocus.current;
    if (!wanted) return;
    refocus.current = null;
    const buttons = [
      ...(root.current?.querySelectorAll<HTMLElement>(
        `[data-remove="${wanted.list}"]`,
      ) ?? []),
    ];
    (
      buttons[wanted.index] ??
      buttons[wanted.index - 1] ??
      choose.current
    )?.focus();
  });
  const choose = useRef<HTMLElement | null>(null);
  const isEditable = !isDisabled && !isReadOnly;
  const error = field.errorMessage || missing;
  const isInvalid = Boolean(error) || Boolean(field.isInvalid);
  const slots = fileField({ isDragging, isInvalid });

  const rules = [
    acceptedTypes?.length
      ? fieldWords.file.types(either(acceptedTypes.map(typeName)))
      : '',
    maxSize ? fieldWords.file.maxSize(formatFileSize(maxSize)) : '',
    maxFiles > 1 ? fieldWords.file.maxCount(formatNumber(maxFiles)) : '',
  ].filter(Boolean);

  // What a native form posts is the real input's files: they follow the list (no DataTransfer in
  // some test DOMs; there the list is still the value a form library or an owner receives).
  useEffect(() => {
    const input = posted.current;
    if (!input || typeof DataTransfer === 'undefined') return;
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    input.files = transfer.files;
  }, [files]);

  useEffect(() => {
    const input = posted.current;
    if (!input) return;
    const onInvalid = (event: Event) => {
      event.preventDefault();
      setMissing(
        input.validity.customError
          ? input.validationMessage
          : fieldWords.file.required,
      );
      const form = input.form;
      const first = form
        ? [...form.elements].find(
            (element) =>
              (element as HTMLInputElement).validity?.valid === false,
          )
        : input;
      if (first === input) choose.current?.focus();
    };
    input.addEventListener('invalid', onInvalid);
    return () => input.removeEventListener('invalid', onInvalid);
  }, []);

  // Picks being transformed. They are taken in the order they were made, so a later pick still wins.
  const [preparing, setPreparing] = useState(0);
  const isPreparing = preparing > 0;
  const queue = useRef(Promise.resolve());
  const isGone = useRef(false);
  const told = useRef(false);
  const tell = useRef(onPreparingChange);
  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
      // Unmounted mid-transform: an owner holding its submit on `true` would wait for good.
      if (told.current) {
        told.current = false;
        tell.current?.(false);
      }
    };
  }, []);
  // The latest render's `take`, for a pick that finishes after the list has changed.
  const taker = useRef<(picked: readonly File[]) => void>(() => {});
  // The one file a one-file field let go of while its successor is made ready.
  const replaced = useRef<File[]>([]);

  // A native form is held while files are on their way, and says why.
  useEffect(() => {
    posted.current?.setCustomValidity(
      isPreparing ? fieldWords.file.notReady : '',
    );
    if (!isPreparing) setMissing(null);
  }, [isPreparing]);

  useLayoutEffect(() => {
    tell.current = onPreparingChange;
  });
  useEffect(() => {
    if (told.current === isPreparing) return;
    told.current = isPreparing;
    tell.current?.(isPreparing);
  }, [isPreparing]);

  const add = (picked: readonly File[]) => {
    if (!isEditable) return;
    if (!transformFile) {
      take(picked);
      return;
    }
    // Nothing older may be sent as if it were the new pick.
    if (maxFiles === 1 && files.length) {
      replaced.current = files;
      field.onChange([]);
    }
    setPreparing((count) => count + 1);
    // One file at a time: a transform may hold a whole decoded photo, and a pick may be of many.
    const prepared = (async () => {
      const ready: File[] = [];
      for (const file of picked) {
        try {
          ready.push(await transformFile(file));
        } catch {
          ready.push(file);
        }
      }
      return ready;
    })();
    queue.current = queue.current
      .then(async () => {
        const ready = await prepared;
        setPreparing((count) => count - 1);
        if (isGone.current) return;
        taker.current(ready);
        // The next pick reads the list this one left.
        await new Promise((done) => setTimeout(done));
      })
      // An owner that throws must not stop the picks after it.
      .catch((error: unknown) => globalThis.reportError?.(error));
  };

  const take = (picked: readonly File[]) => {
    if (!isEditable) return;
    // A one-file field: a new pick replaces the file, and only its first file is taken.
    const taken = maxFiles === 1 ? [] : [...files];
    const refused: Rejected[] = [];
    for (const file of picked) {
      const reason = !accepts(file, acceptedTypes)
        ? fieldWords.file.wrongType
        : maxSize !== undefined && file.size > maxSize
          ? fieldWords.file.tooBig(formatFileSize(maxSize))
          : taken.length >= maxFiles
            ? fieldWords.file.tooMany(formatNumber(maxFiles))
            : null;
      if (reason)
        refused.push({
          id: `${file.name}-${file.size}-${Math.random()}`,
          name: file.name,
          reason,
        });
      else taken.push(file);
    }
    setRejected(refused);
    setMissing(null);
    // Nothing taken from this pick: the file already chosen stays, one let go of for it included.
    const kept = files.length ? files : replaced.current;
    if (maxFiles === 1) replaced.current = taken.length ? taken : kept;
    field.onChange(taken.length || maxFiles > 1 ? taken : kept);
  };
  useLayoutEffect(() => {
    taker.current = take;
  });

  const helpIds = [
    description ? `${id}-description` : '',
    rules.length ? `${id}-rules` : '',
    error ? `${id}-error` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={root}
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={helpIds || undefined}
      className={slots.root({ className })}
      data-testid={testId}
      data-invalid={isInvalid || undefined}
      data-disabled={isDisabled || undefined}
      data-readonly={isReadOnly || undefined}
    >
      <span id={`${id}-label`} className={slots.label()}>
        {label}
        {/* A group and a button take no aria-required: the name says it, as a required select's does. */}
        {isRequired ? (
          <span className="sr-only">، {t.validation.requiredMark}</span>
        ) : null}
      </span>
      <input
        ref={posted}
        data-posted=""
        type="file"
        name={field.name}
        multiple={maxFiles > 1}
        required={isRequired && files.length === 0}
        disabled={isDisabled}
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={() => {}}
      />
      <div
        className={slots.zone()}
        // Dropping is a mouse's shortcut; the button does the same for everyone.
        onDragOver={(event: DragEvent) => {
          if (!isEditable) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event: DragEvent) => {
          setDragging(false);
          if (!isEditable) return;
          event.preventDefault();
          add([...event.dataTransfer.files]);
        }}
      >
        <FileTrigger
          acceptedFileTypes={acceptedTypes ? [...acceptedTypes] : undefined}
          allowsMultiple={maxFiles > 1}
          onSelect={(list) => {
            if (list) add([...list]);
          }}
        >
          <Button
            ref={(element: HTMLButtonElement | null) => {
              choose.current = element;
              field.inputRef(element);
            }}
            variant="secondary"
            size="sm"
            className="pointer-coarse:min-h-11"
            isDisabled={!isEditable}
            isPending={isPreparing}
            aria-describedby={helpIds || undefined}
            onBlur={field.onBlur}
          >
            {({ isPending }) => (
              <>
                {isPending ? <Spinner color="current" size="sm" /> : null}
                {chooseLabel}
              </>
            )}
          </Button>
        </FileTrigger>
        {isEditable ? (
          <span className={slots.drop()} aria-hidden="true">
            <UploadIcon />
            {fieldWords.file.drop}
          </span>
        ) : null}
      </div>
      {/* Heard when it appears: the busy button alone says nothing. */}
      <p role="status" className={isPreparing ? slots.help() : 'sr-only'}>
        {isPreparing ? fieldWords.file.preparing : ''}
      </p>
      {description ? (
        <p id={`${id}-description`} className={slots.help()}>
          {description}
        </p>
      ) : null}
      {rules.length ? (
        <p id={`${id}-rules`} className={slots.help()}>
          {rules.join('؛ ')}
        </p>
      ) : null}
      {files.length ? (
        <ul aria-label={fieldWords.file.chosen} className={slots.list()}>
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className={slots.item()}>
              {showPreview && file.type.startsWith('image/') ? (
                <Picture file={file} className={slots.picture()} />
              ) : (
                <FileIcon aria-hidden className={slots.kind()} />
              )}
              <span className={slots.name()} dir="auto">
                {file.name}
              </span>
              <span className={slots.size()}>{formatFileSize(file.size)}</span>
              {isEditable ? (
                <Button
                  isIconOnly
                  size="sm"
                  variant="ghost"
                  aria-label={fieldWords.file.remove(file.name)}
                  data-remove="files"
                  onPress={() => {
                    refocus.current = { list: 'files', index };
                    field.onChange(files.filter((_, at) => at !== index));
                  }}
                >
                  <CloseIcon />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {/* Said when it appears: the person picked something and it was not taken. */}
      <div aria-live="polite">
        {rejected.length ? (
          <ul className={slots.list()}>
            {rejected.map((item) => (
              <li key={item.id} className={slots.item()}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={slots.name()} dir="auto">
                    {item.name}
                  </span>
                  <span className={slots.rejected()}>{item.reason}</span>
                </span>
                <Button
                  isIconOnly
                  size="sm"
                  variant="ghost"
                  aria-label={fieldWords.file.remove(item.name)}
                  data-remove="rejected"
                  onPress={() => {
                    refocus.current = {
                      list: 'rejected',
                      index: rejected.indexOf(item),
                    };
                    setRejected((all) =>
                      all.filter((one) => one.id !== item.id),
                    );
                  }}
                >
                  <CloseIcon />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-error`} className={slots.error()}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
