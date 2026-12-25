import type { ContextMenuRootProps } from '@kobalte/core/context-menu';
import type { Component } from 'solid-js';

import { omit, Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@/shared/ui-kit';

import type { LaunchControl } from '../model/runningInstances';

export type InstanceContextMenuProps = ContextMenuRootProps & {
  launchControl: LaunchControl;
  onPlay?: () => void;
  onStop?: () => void;
  onOpenFolder?: () => void;
  onOpenSettings?: () => void;
  onRemove?: () => void;
  /** A launch or a removal is going on. */
  isLoading?: boolean;
  /** Tells the two apart: during a launch the folder and the settings stay at hand. */
  isLaunching?: boolean;
};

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

  const [{ t }] = useTranslation();

  const isRemoving = () => props.isLoading && !props.isLaunching;

  return (
    <ContextMenu {...others}>
      {props.children}
      <ContextMenuContent>
        <Show
          when={props.launchControl !== 'stop'}
          fallback={
            <ContextMenuItem
              class='
                hover:bg-destructive! hover:text-destructive-foreground
                w-full
              '
              onSelect={props.onStop}
            >
              {t('instance.stop')}
            </ContextMenuItem>
          }
        >
          <ContextMenuItem
            class='
              hover:bg-success! hover:text-success-foreground
              w-full
            '
            onSelect={props.onPlay}
            disabled={props.launchControl === 'blocked'}
          >
            {t('instance.launch')}
          </ContextMenuItem>
        </Show>
        <ContextMenuSeparator />
        <ContextMenuItem
          class='w-full'
          onSelect={props.onOpenFolder}
          disabled={isRemoving()}
        >
          {t('instance.openFolder')}
        </ContextMenuItem>
        <ContextMenuItem
          class='w-full'
          onSelect={props.onOpenSettings}
          disabled={isRemoving()}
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
