import type { DropdownMenuRootProps } from '@kobalte/core/dropdown-menu';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { DropdownMenu, DropdownMenuContent } from '@/shared/ui-kit';

import {
  InstanceMenuItems,
  type InstanceMenuItemsProps,
} from './InstanceMenuItems';

export type InstanceDropdownMenuProps = DropdownMenuRootProps &
  InstanceMenuItemsProps & {
    /** The menu has gone, and is about to give the focus back to its trigger. */
    onClosed?: () => void;
  };

/** The same menu under a button; the children are its trigger. */
export const InstanceDropdownMenu: Component<InstanceDropdownMenuProps> = (
  props,
) => {
  const others = omit(
    props,
    'launchControl',
    'onPlay',
    'onStop',
    'onOpenFolder',
    'onOpenSettings',
    'onRemove',
    'isLoading',
    'isLaunching',
    'children',
    'onClosed',
  );

  return (
    <DropdownMenu placement='bottom-start' {...others}>
      {props.children}
      <DropdownMenuContent onCloseAutoFocus={() => props.onClosed?.()}>
        <InstanceMenuItems {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
