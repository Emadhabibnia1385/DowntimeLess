'use client';

import { Select as HeroSelect, type SelectProps } from '@heroui/react';
import { OpenLayer } from '../providers/OpenLayer';
import { t } from '../strings';

// The placeholder defaults to Persian (HeroUI's is English), also when a field passes undefined. While its
// list is open it is the top layer, so the host's Back closes the list first.
export function Select<
  T extends object,
  M extends 'single' | 'multiple' = 'single',
>({
  placeholder = t.common.selectPlaceholder,
  children,
  ...props
}: SelectProps<T, M>) {
  return (
    <HeroSelect<T, M> placeholder={placeholder} {...props}>
      {typeof children === 'function' ? (
        (values) => (
          <>
            <OpenLayer />
            {children(values)}
          </>
        )
      ) : (
        <>
          <OpenLayer />
          {children}
        </>
      )}
    </HeroSelect>
  );
}

Select.Trigger = HeroSelect.Trigger;
Select.Value = HeroSelect.Value;
Select.Indicator = HeroSelect.Indicator;
Select.ClearButton = HeroSelect.ClearButton;
Select.Popover = HeroSelect.Popover;
