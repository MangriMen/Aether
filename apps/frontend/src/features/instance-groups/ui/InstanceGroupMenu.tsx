import type { Component } from 'solid-js';

import IconMdiDotsHorizontal from '~icons/mdi/dots-horizontal';

import { useAfterMenuClosed } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
} from '@/shared/ui-kit';

export type InstanceGroupMenuProps = {
  name: string;
  onEdit: () => void;
  onRemove: () => void;
  /**
   * What the group is put before to go up or down; `null` is the end. Without one the item is
   * off: the group is at that end, or the neighbours are not seen.
   */
  upBeforeId?: string;
  downBeforeId?: string | null;
  onMove: (beforeId: string | null) => void;
};

/** The "…" of the header of a group. */
export const InstanceGroupMenu: Component<InstanceGroupMenuProps> = (props) => {
  const [{ t }] = useTranslation();

  // Both may open a dialog, which would lose the focus to the menu that is closing.
  const chosen = useAfterMenuClosed();

  return (
    <DropdownMenu placement='bottom-start'>
      {/* A function: both the trigger and the tooltip take `as`. */}
      <DropdownMenuTrigger
        as={(triggerProps: object) => (
          <CombinedTooltip
            {...triggerProps}
            label={t('home.groups.actions', { name: props.name })}
            as={IconButton}
            variant='ghost'
            size='sm'
            icon={IconMdiDotsHorizontal}
          />
        )}
      />
      <DropdownMenuContent onCloseAutoFocus={chosen.onMenuClosed}>
        <DropdownMenuItem onSelect={() => chosen.defer(props.onEdit)}>
          {t('home.groups.edit')}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={props.upBeforeId === undefined}
          onSelect={() => props.onMove(props.upBeforeId!)}
        >
          {t('home.groups.moveUp')}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={props.downBeforeId === undefined}
          onSelect={() => props.onMove(props.downBeforeId!)}
        >
          {t('home.groups.moveDown')}
        </DropdownMenuItem>
        <DropdownMenuItem
          class='focus:bg-destructive focus:text-destructive-foreground'
          onSelect={() => chosen.defer(props.onRemove)}
        >
          {t('home.groups.remove')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
