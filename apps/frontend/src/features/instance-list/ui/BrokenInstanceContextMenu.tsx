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

export type BrokenInstanceContextMenuProps = ContextMenuRootProps & {
  onOpenFolder?: () => void;
  onRemove?: () => void;
  disableOpenFolder?: boolean;
};

/** The menu of a damaged instance: only what can be done with one. */
export const BrokenInstanceContextMenu: Component<
  BrokenInstanceContextMenuProps
> = (props) => {
  const others = omit(
    props,
    'onOpenFolder',
    'onRemove',
    'disableOpenFolder',
    'children',
  );

  const [{ t }] = useTranslation();

  return (
    <ContextMenu {...others}>
      {props.children}
      <ContextMenuContent>
        <ContextMenuItem
          class='w-full'
          onSelect={props.onOpenFolder}
          disabled={props.disableOpenFolder}
        >
          {t('instance.openFolder')}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          class='
            hover:bg-destructive! hover:text-destructive-foreground
            w-full
          '
          onSelect={props.onRemove}
        >
          {t('common.remove')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
