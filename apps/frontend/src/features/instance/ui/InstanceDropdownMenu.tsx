import type { DropdownMenuRootProps } from '@kobalte/core/dropdown-menu';
import type { Component } from 'solid-js';

import { createEffect, createSignal, omit } from 'solid-js';

import { DropdownMenu, DropdownMenuContent } from '@/shared/ui-kit';

import {
  INSTANCE_MENU_KEYS,
  InstanceMenuItems,
  type InstanceMenuContentProps,
} from './InstanceMenuItems';

export type InstanceDropdownMenuProps = DropdownMenuRootProps &
  InstanceMenuContentProps;

/** The same menu under a button; the children are its trigger. */
export const InstanceDropdownMenu: Component<InstanceDropdownMenuProps> = (
  props,
) => {
  const others = omit(props, ...INSTANCE_MENU_KEYS, 'children', 'onOpenChange');

  const [isOpen, setIsOpen] = createSignal(false);

  const handleOpenChange = (value: boolean) => {
    setIsOpen(value);
    props.onOpenChange?.(value);
  };

  createEffect(
    () => props.closeKey,
    (key, previous) => {
      if (previous !== undefined && key !== previous) {
        setIsOpen(false);
      }
    },
  );

  return (
    <DropdownMenu
      placement='bottom-start'
      {...others}
      open={isOpen()}
      onOpenChange={handleOpenChange}
    >
      {props.children}
      <DropdownMenuContent onCloseAutoFocus={() => props.onClosed?.()}>
        <InstanceMenuItems {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
