import type { ContextMenuRootProps } from '@kobalte/core/context-menu';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { ContextMenu, ContextMenuContent } from '@/shared/ui-kit';

import {
  INSTANCE_MENU_KEYS,
  InstanceMenuItems,
  type InstanceMenuContentProps,
} from './InstanceMenuItems';

export type InstanceContextMenuProps = ContextMenuRootProps &
  InstanceMenuContentProps;

export const InstanceContextMenu: Component<InstanceContextMenuProps> = (
  props,
) => {
  const others = omit(props, ...INSTANCE_MENU_KEYS, 'children');

  return (
    <ContextMenu {...others}>
      {props.children}
      <ContextMenuContent onCloseAutoFocus={() => props.onClosed?.()}>
        <InstanceMenuItems {...props} />
      </ContextMenuContent>
    </ContextMenu>
  );
};
