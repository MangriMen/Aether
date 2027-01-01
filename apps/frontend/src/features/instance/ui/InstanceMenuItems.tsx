import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { ContextMenuItem, ContextMenuSeparator } from '@/shared/ui-kit';

import { isBeingRemoved, type LaunchControl } from '../model/runningInstances';
import { InstancePinMenuItem } from './InstancePinMenuItem';

export type InstanceMenuItemsProps = {
  instanceId: string;
  launchControl: LaunchControl;
  onTogglePin: (isPinned: boolean) => void;
  onPlay?: () => void;
  onStop?: () => void;
  onOpenFolder?: () => void;
  onOpenSettings?: () => void;
  onRemove?: () => void;
  /** A launch or a removal is going on. */
  isLoading?: boolean;
  /** Tells the two apart: during a launch the folder and the settings stay at hand. */
  isLaunching?: boolean;
  /** Where Play and Stop stand as a button beside the menu. */
  hasNoLaunch?: boolean;
  /** Items of another module, after "Pin". */
  extraItems?: (isDisabled: () => boolean) => JSX.Element;
};

export type InstanceMenuContentProps = InstanceMenuItemsProps & {
  /** Of a dropdown: it has gone, and is about to give the focus back to its trigger. */
  onClosed?: () => void;
  /** Of a dropdown: it closes when this changes, as its items are then about something else. */
  closeKey?: string;
};

/** What the two menus keep from their Kobalte roots. */
export const INSTANCE_MENU_KEYS = [
  'instanceId',
  'launchControl',
  'onTogglePin',
  'onPlay',
  'onStop',
  'onOpenFolder',
  'onOpenSettings',
  'onRemove',
  'isLoading',
  'isLaunching',
  'hasNoLaunch',
  'extraItems',
  'onClosed',
  'closeKey',
] as const satisfies readonly (keyof InstanceMenuContentProps)[];

/**
 * What a menu of an instance offers. The parts are those of the context menu; in Kobalte they are
 * the same in a dropdown.
 */
export const InstanceMenuItems: Component<InstanceMenuItemsProps> = (props) => {
  const [{ t }] = useTranslation();

  const isRemoving = () => isBeingRemoved(props);

  return (
    <>
      <Show when={!props.hasNoLaunch}>
        <Show
          when={props.launchControl !== 'stop'}
          fallback={
            <ContextMenuItem
              class='w-full'
              variant='destructive'
              onSelect={props.onStop}
            >
              {t('instance.stop')}
            </ContextMenuItem>
          }
        >
          <ContextMenuItem
            class='hover:bg-success! hover:text-success-foreground w-full'
            onSelect={props.onPlay}
            disabled={props.launchControl === 'blocked'}
          >
            {t('instance.launch')}
          </ContextMenuItem>
        </Show>
        <ContextMenuSeparator />
      </Show>
      <InstancePinMenuItem
        instanceId={props.instanceId}
        disabled={isRemoving()}
        onSelect={props.onTogglePin}
      />
      <Show when={props.extraItems}>{(items) => items()(isRemoving)}</Show>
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
        class='w-full'
        variant='destructive'
        onSelect={props.onRemove}
        disabled={props.isLoading}
      >
        {t('common.remove')}
      </ContextMenuItem>
    </>
  );
};
