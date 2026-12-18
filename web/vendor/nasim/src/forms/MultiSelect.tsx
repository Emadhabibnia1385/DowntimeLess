'use client';

import {
  ComboBox,
  Description,
  Input,
  Label,
  ListBox,
  Tag,
  TagGroup,
} from '@heroui/react';
import { type ComponentProps, use } from 'react';
import { ComboBoxStateContext } from 'react-aria-components/ComboBox';
import { tv } from 'tailwind-variants';
import { Button } from '../primitives';
import { OpenLayer } from '../providers/OpenLayer';
import { t } from '../strings';
import {
  type Binding,
  type FieldProps,
  WithBinding,
  describes,
} from './binding';
import { FieldMessage } from './fieldMessage';

const root = tv({ base: 'flex w-full flex-col gap-1' });

type MultiSelectProps = FieldProps &
  Binding<string[]> & {
    /** The choices the box searches, in the order shown; `value` is what the form holds, `label` what the person reads. */
    options: readonly { value: string; label: string; isDisabled?: boolean }[];
    /** Defaults to «جست‌وجو و انتخاب». */
    placeholder?: string;
  };

// Several of a list's options (a few panels, servers, plans): a combo box that searches and keeps choosing,
// and what is chosen below it as tags, each with its own remove button and one «پاک کردن همه». In a form
// the value is the array of the chosen `value`s, in the order they were chosen; undefined counts as none.
export function MultiSelect({
  label,
  description,
  isRequired,
  isDisabled,
  isReadOnly,
  onBlur,
  ref,
  className,
  'data-testid': testId,
  options,
  placeholder = t.multiSelect.placeholder,
  ...binding
}: MultiSelectProps) {
  return (
    <WithBinding<string[]>
      binding={binding as Binding<string[]>}
      fieldRef={ref}
      onBlur={onBlur}
    >
      {(field) => {
        const chosen = field.value ?? [];
        const isEditable = !isDisabled && !isReadOnly;
        return (
          <div className={root({ className })} data-testid={testId}>
            {/* What a native form posts: one entry per chosen value, under the field's name. */}
            {field.name
              ? chosen.map((value) => (
                  <input
                    key={value}
                    type="hidden"
                    name={field.name}
                    value={value}
                  />
                ))
              : null}
            <ComboBox
              fullWidth
              className="contents"
              {...describes(description)}
              selectionMode="multiple"
              // Not on focus (HeroUI's default): the form focusing a refused field opened the list over
              // its message (F5). A press on the box, the arrow, Alt+Down or typing open it.
              menuTrigger="input"
              allowsEmptyCollection
              value={chosen}
              onChange={(keys) => field.onChange(keys.map(String))}
              onBlur={field.onBlur}
              isInvalid={field.isInvalid}
              isRequired={isRequired}
              isDisabled={isDisabled}
              isReadOnly={isReadOnly}
              disabledKeys={options
                .filter((option) => option.isDisabled)
                .map((option) => option.value)}
              validationBehavior={field.validationBehavior}
            >
              <Label>{label}</Label>
              <ComboBox.InputGroup>
                <SearchInput ref={field.inputRef} placeholder={placeholder} />
                <ComboBox.Trigger />
              </ComboBox.InputGroup>
              {description ? (
                <Description className="order-2">{description}</Description>
              ) : null}
              <FieldMessage
                className="order-2"
                message={field.errorMessage}
                limits={{ missing: t.validation.choose }}
              />
              <ComboBox.Popover>
                <OpenLayer />
                <ListBox
                  selectionMode="multiple"
                  renderEmptyState={() => (
                    <p className="p-3 text-sm text-muted">
                      {t.multiSelect.noResults}
                    </p>
                  )}
                >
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
              </ComboBox.Popover>
            </ComboBox>
            {/* Drawn under the box, before its help and message (F20). Outside the combo box, whose
                collection would take the tags for its own options; it is display: contents, so the
                order classes place its parts and these tags in one column. */}
            {chosen.length ? (
              <div className="order-1 flex items-start justify-between gap-2">
                <TagGroup
                  aria-label={t.multiSelect.selected}
                  disabledKeys={isEditable ? undefined : chosen}
                  onRemove={(keys) =>
                    field.onChange(chosen.filter((value) => !keys.has(value)))
                  }
                >
                  <TagGroup.List
                    className="pointer-coarse:gap-3"
                    items={chosen.map((value) => ({
                      id: value,
                      label:
                        options.find((option) => option.value === value)
                          ?.label ?? value,
                    }))}
                  >
                    {(tag) => (
                      <Tag id={tag.id} textValue={tag.label}>
                        {({ allowsRemoving }) => (
                          <>
                            {tag.label}
                            {allowsRemoving ? (
                              <Tag.RemoveButton
                                aria-label={t.multiSelect.remove}
                              />
                            ) : null}
                          </>
                        )}
                      </Tag>
                    )}
                  </TagGroup.List>
                </TagGroup>

                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 pointer-coarse:min-h-11"
                  isDisabled={!isEditable}
                  onPress={() => field.onChange([])}
                >
                  {t.multiSelect.clear}
                </Button>
              </div>
            ) : null}
          </div>
        );
      }}
    </WithBinding>
  );
}

// The combo box's input, which also opens the list on a press: only a person presses, so the form's own
// focus on a refused field leaves it closed.
function SearchInput(props: ComponentProps<typeof Input>) {
  const state = use(ComboBoxStateContext);
  return (
    <Input
      {...props}
      onClick={(event) => {
        // React Aria keeps a read-only box shut on its own paths; this press is ours to guard.
        if (event.currentTarget.readOnly) return;
        if (state && !state.isOpen) state.open(null, 'manual');
      }}
    />
  );
}
