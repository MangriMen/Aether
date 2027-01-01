import type { ContextMenuRootProps } from '@kobalte/core/context-menu';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  useAfterMenuClosed,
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

  // The question opens after the menu has gone, which would take its focus.
  const chosen = useAfterMenuClosed();

  return (
    <ContextMenu {...others}>
      {props.children}
      <ContextMenuContent onCloseAutoFocus={chosen.onMenuClosed}>
        <ContextMenuItem
          class='w-full'
          onSelect={props.onOpenFolder}
          disabled={props.disableOpenFolder}
        >
          {t('instance.openFolder')}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          class='w-full'
          variant='destructive'
          onSelect={() => props.onRemove && chosen.defer(props.onRemove)}
        >
          {t('common.remove')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
