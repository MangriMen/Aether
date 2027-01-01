import type { Component } from 'solid-js';

import { For, Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  ContextMenuCheckboxItem,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from '@/shared/ui-kit';

import type { InstanceGroup } from '../model/instanceGroup';

import { useInstanceGroups } from '../api/instanceGroups';

export type InstanceGroupsSubmenuProps = {
  isChecked: (group: InstanceGroup) => boolean;
  onToggle: (group: InstanceGroup, isChecked: boolean) => void;
  onNewGroup: () => void;
  disabled?: boolean;
};

/**
 * "Groups" in the menu of an instance. Read here, so that only an open menu watches the groups.
 * The parts are those of the context menu; in Kobalte they are the same in a dropdown.
 */
export const InstanceGroupsSubmenu: Component<InstanceGroupsSubmenuProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const groups = useInstanceGroups();

  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger class='w-full' disabled={props.disabled}>
        {t('home.arrange.groups.title')}
      </ContextMenuSubTrigger>
      <ContextMenuPortal>
        <ContextMenuSubContent class='max-w-64'>
          <For each={groups.data()} keyed={(group) => group.id}>
            {(group) => (
              <ContextMenuCheckboxItem
                checked={props.isChecked(group())}
                onChange={(isChecked) => props.onToggle(group(), isChecked)}
              >
                <span class='truncate' title={group().name}>
                  {group().name}
                </span>
              </ContextMenuCheckboxItem>
            )}
          </For>
          <Show when={groups.data()?.length}>
            <ContextMenuSeparator />
          </Show>
          <ContextMenuItem onSelect={props.onNewGroup}>
            {t('home.arrange.groups.new')}
          </ContextMenuItem>
        </ContextMenuSubContent>
      </ContextMenuPortal>
    </ContextMenuSub>
  );
};
