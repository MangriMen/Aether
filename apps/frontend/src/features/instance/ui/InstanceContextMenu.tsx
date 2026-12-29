import type { ContextMenuRootProps } from '@kobalte/core/context-menu';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { ContextMenu, ContextMenuContent } from '@/shared/ui-kit';

import {
  InstanceMenuItems,
  type InstanceMenuItemsProps,
} from './InstanceMenuItems';

export type InstanceContextMenuProps = ContextMenuRootProps &
  InstanceMenuItemsProps;

export const InstanceContextMenu: Component<InstanceContextMenuProps> = (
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
  );

  return (
    <ContextMenu {...others}>
      {props.children}
      <ContextMenuContent>
        <InstanceMenuItems {...props} />
      </ContextMenuContent>
    </ContextMenu>
  );
};
