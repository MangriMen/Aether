import type { Component } from 'solid-js';

import { createMemo, Show } from 'solid-js';

import {
  InstanceGroupMenu,
  type InstanceGroup,
} from '@/features/instance-groups';
import { isModLoader, MOD_LOADER_NAMES } from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { GroupHeader } from '../model/instanceOrder';

import { CARD_SLOT_ATTRIBUTE } from '../lib/useCardFlip';
import { InstanceGroupEmpty } from './InstanceGroupEmpty';
import { InstanceGroupHeading } from './InstanceGroupHeading';

export type InstanceGroupHeaderProps = {
  header: GroupHeader;
  shownIds: ReadonlySet<string>;
  class?: string;
  isCollapsed: boolean;
  /** Part of the groups is hidden: a neighbour on the screen is not a neighbour. */
  isSearching: boolean;
  onToggle: (groupKey: string) => void;
  onEditGroup: (group: InstanceGroup) => void;
  onRemoveGroup: (group: InstanceGroup) => void;
  onMoveGroup: (group: InstanceGroup, beforeId: string | null) => void;
};

/** The row above a group, with how many of it are shown; hidden with none. */
export const InstanceGroupHeader: Component<InstanceGroupHeaderProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const count = createMemo(
    () => props.header.memberIds.filter((id) => props.shownIds.has(id)).length,
  );

  // By what the core says: a filter that hides every member does not make a group empty.
  const isEmptyGroup = () => props.header.group?.instanceIds.length === 0;

  const title = () => {
    switch (props.header.kind) {
      case 'broken':
        return t('home.filters.states.broken');
      case 'others':
        return t('home.groups.others');
      case 'custom':
        return props.header.value;
      default:
        return isModLoader(props.header.value)
          ? MOD_LOADER_NAMES[props.header.value]
          : props.header.value;
    }
  };

  return (
    <div
      {...{ [CARD_SLOT_ATTRIBUTE]: '' }}
      class={cn('min-w-0 col-span-full', props.class)}
      hidden={count() === 0 && !isEmptyGroup()}
    >
      <div class='gap-1 flex items-center'>
        <InstanceGroupHeading
          groupKey={props.header.groupKey}
          title={title()}
          count={count()}
          isCollapsed={props.isCollapsed}
          isLocked={props.isSearching}
          onToggle={() => props.onToggle(props.header.groupKey)}
        />
        <Show when={props.header.group}>
          {(group) => (
            <InstanceGroupMenu
              name={group().name}
              onEdit={() => props.onEditGroup(group())}
              onRemove={() => props.onRemoveGroup(group())}
              upBeforeId={
                props.isSearching ? undefined : props.header.upBeforeId
              }
              downBeforeId={
                props.isSearching ? undefined : props.header.downBeforeId
              }
              onMove={(beforeId) => props.onMoveGroup(group(), beforeId)}
            />
          )}
        </Show>
      </div>
      <Show when={isEmptyGroup() && !props.isCollapsed && props.header.group}>
        {(group) => (
          <InstanceGroupEmpty onAdd={() => props.onEditGroup(group())} />
        )}
      </Show>
    </div>
  );
};
