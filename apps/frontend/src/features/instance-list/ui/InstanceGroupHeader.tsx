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
import { GROUP_HEADING_ATTRIBUTE } from '../lib/useGroupActions';
import { InstanceGroupEmpty } from './InstanceGroupEmpty';

export type InstanceGroupHeaderProps = {
  header: GroupHeader;
  shownIds: ReadonlySet<string>;
  class?: string;
  onEditGroup: (group: InstanceGroup) => void;
  onRemoveGroup: (group: InstanceGroup) => void;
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
      <div class='min-h-8 gap-1 flex items-center'>
        <h3
          {...{ [GROUP_HEADING_ATTRIBUTE]: props.header.groupKey }}
          // The focus comes here from a group that is removed.
          tabindex={-1}
          class='
            min-w-0 gap-1.5 rounded-sm px-0.5 text-sm font-semibold
            focus-visible:ring-ring focus-visible:ring-2
            focus-visible:outline-none focus-visible:ring-inset
            flex items-baseline
          '
        >
          <span class='truncate' title={title()}>
            {title()}
          </span>
          <span class='text-muted-foreground font-normal shrink-0'>
            {count()}
          </span>
        </h3>
        <Show when={props.header.group}>
          {(group) => (
            <InstanceGroupMenu
              name={group().name}
              onEdit={() => props.onEditGroup(group())}
              onRemove={() => props.onRemoveGroup(group())}
            />
          )}
        </Show>
      </div>
      <Show when={isEmptyGroup() && props.header.group}>
        {(group) => (
          <InstanceGroupEmpty onAdd={() => props.onEditGroup(group())} />
        )}
      </Show>
    </div>
  );
};
