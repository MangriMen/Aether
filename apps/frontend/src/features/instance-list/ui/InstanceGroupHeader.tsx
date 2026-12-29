import type { Component } from 'solid-js';

import { createMemo } from 'solid-js';

import { isModLoader, MOD_LOADER_NAMES } from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { GroupHeader } from '../model/instanceOrder';

import { CARD_SLOT_ATTRIBUTE } from '../lib/useCardFlip';

export type InstanceGroupHeaderProps = {
  header: GroupHeader;
  shownIds: ReadonlySet<string>;
  class?: string;
};

/** The row above a group, with how many of it are shown; hidden with none. */
export const InstanceGroupHeader: Component<InstanceGroupHeaderProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const count = createMemo(
    () => props.header.memberIds.filter((id) => props.shownIds.has(id)).length,
  );

  const title = () => {
    if (props.header.kind === 'broken') {
      return t('home.filters.states.broken');
    }

    return isModLoader(props.header.value)
      ? MOD_LOADER_NAMES[props.header.value]
      : props.header.value;
  };

  return (
    <div
      {...{ [CARD_SLOT_ATTRIBUTE]: '' }}
      class={cn('col-span-full', props.class)}
      hidden={count() === 0}
    >
      <h3 class='gap-1.5 px-0.5 text-sm font-semibold flex items-baseline'>
        {title()}
        <span class='text-muted-foreground font-normal'>{count()}</span>
      </h3>
    </div>
  );
};
