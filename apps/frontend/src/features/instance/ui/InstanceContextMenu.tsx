import type { ContextMenuRootProps } from '@kobalte/core/context-menu';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@/shared/ui-kit';

export type InstanceContextMenuProps = ContextMenuRootProps & {
  onPlay?: () => void;
  onOpenFolder?: () => void;
  onOpenSettings?: () => void;
  onRemove?: () => void;
  isLoading?: boolean;
};

export const InstanceContextMenu: Component<InstanceContextMenuProps> = (
  props,
) => {
  const others = omit(
    props,
    'onPlay',
    'onOpenFolder',
    'onOpenSettings',
    'onRemove',
    'isLoading',
    'children',
  );

  const [{ t }] = useTranslation();

  return (
    <ContextMenu {...others}>
      {props.children}
      <ContextMenuContent>
        <ContextMenuItem
          class='
            hover:bg-success! hover:text-success-foreground
            w-full
          '
          onSelect={props.onPlay}
          disabled={props.isLoading}
        >
          {t('instance.launch')}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          class='w-full'
          onSelect={props.onOpenFolder}
          disabled={props.isLoading}
        >
          {t('instance.openFolder')}
        </ContextMenuItem>
        <ContextMenuItem
          class='w-full'
          onSelect={props.onOpenSettings}
          disabled={props.isLoading}
        >
          {t('instance.settings')}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          class='
            hover:bg-destructive! hover:text-destructive-foreground
            w-full
          '
          onSelect={props.onRemove}
          disabled={props.isLoading}
        >
          {t('common.remove')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
