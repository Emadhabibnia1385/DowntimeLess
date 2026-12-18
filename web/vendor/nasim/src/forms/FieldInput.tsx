'use client';

import { TextFieldContext } from '@heroui/react';
import { inputVariants } from '@heroui/styles';
import { type ComponentProps, use, useMemo } from 'react';
import { Input } from 'react-aria-components/Input';
import { cx } from 'tailwind-variants';

type FieldInputProps = Omit<ComponentProps<typeof Input>, 'className'> & {
  className?: string;
};

// HeroUI's Input as a text field draws it: the same element, classes and data-slot. HeroUI's own reads
// ComboBoxContext too, and that import brings the whole combo box (its popover, list box and overlay
// code, about 60 KB gzip) to every page with a text field; a field outside a combo box never needs it.
export function FieldInput({ className, ...rest }: FieldInputProps) {
  const { variant } = use(TextFieldContext);
  const styles = useMemo(() => inputVariants({ variant }), [variant]);
  return (
    <Input
      className={className ? cx(styles, className) : styles}
      data-slot="input"
      {...rest}
    />
  );
}
