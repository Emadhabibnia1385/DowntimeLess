'use client';

import {
  Dropdown as HeroDropdown,
  Popover as HeroPopover,
} from '@heroui/react';
import type { ComponentProps } from 'react';
import { OpenLayer } from '../providers/OpenLayer';

// HeroUI's menu and popover, registered as layers while open: the host's Back closes them first.

export type DropdownProps = ComponentProps<typeof HeroDropdown>;
export type PopoverProps = ComponentProps<typeof HeroPopover>;

function DropdownRoot({ children, ...props }: DropdownProps) {
  return (
    <HeroDropdown {...props}>
      <OpenLayer />
      {children}
    </HeroDropdown>
  );
}

function PopoverRoot({ children, ...props }: PopoverProps) {
  return (
    <HeroPopover {...props}>
      <OpenLayer />
      {children}
    </HeroPopover>
  );
}

// React Aria centres a layer under its trigger and lets it reach 12px from the screen's edge, so a menu
// under a trigger at the start of a row stuck out past the page's own margin (audit O14). A layer opens
// along its trigger's start edge instead, and keeps the page gutter (16px) from the screen's edge.
const GUTTER = 16;

function DropdownPopover({
  placement = 'bottom start',
  containerPadding = GUTTER,
  ...props
}: ComponentProps<typeof HeroDropdown.Popover>) {
  return (
    <HeroDropdown.Popover
      placement={placement}
      containerPadding={containerPadding}
      {...props}
    />
  );
}

function PopoverContent({
  placement = 'bottom start',
  containerPadding = GUTTER,
  ...props
}: ComponentProps<typeof HeroPopover.Content>) {
  return (
    <HeroPopover.Content
      placement={placement}
      containerPadding={containerPadding}
      {...props}
    />
  );
}

export const Dropdown = Object.assign(DropdownRoot, {
  ...HeroDropdown,
  Root: DropdownRoot,
  Popover: DropdownPopover,
});

export const Popover = Object.assign(PopoverRoot, {
  ...HeroPopover,
  Root: PopoverRoot,
  Content: PopoverContent,
});
