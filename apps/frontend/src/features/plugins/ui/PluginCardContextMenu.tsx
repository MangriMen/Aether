import type { ContextMenuRootProps } from '@kobalte/core/context-menu';
import type { Component } from 'solid-js';

import { Switch, Match, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@/shared/ui-kit';
import { stopPropagation } from '@/shared/utils';

export type PluginContextMenuProps = ContextMenuRootProps & {
  onToggleEnabled?: () => void;
  onRemove?: () => void;
  isDisabled?: boolean;
  isLoading?: boolean;
  isEnabled?: boolean;
  isBusy?: boolean;
};

export const PluginContextMenu: Component<PluginContextMenuProps> = (props) => {
  const others = omit(
    props,
    'onToggleEnabled',
    'onRemove',
    'isDisabled',
    'isLoading',
    'isEnabled',
    'isBusy',
    'children',
  );

  const [{ t }] = useTranslation();

  return (
    <ContextMenu {...others}>
      {props.children}
      <ContextMenuContent
        onClick={stopPropagation}
        onMouseDown={stopPropagation}
        onKeyDown={stopPropagation}
      >
        <ContextMenuItem
          class='
            hover:bg-primary! hover:text-primary-foreground
            w-full
          '
          onSelect={props.onToggleEnabled}
          disabled={props.isLoading || props.isBusy}
        >
          <Switch>
            <Match when={props.isDisabled || props.isLoading}>
              {t('common.enable')}
            </Match>
            <Match when={props.isEnabled}>{t('common.disable')}</Match>
          </Switch>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          class='
            hover:bg-destructive! hover:text-destructive-foreground
            w-full
          '
          onSelect={props.onRemove}
          disabled={props.isLoading || props.isBusy}
        >
          {t('common.remove')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
