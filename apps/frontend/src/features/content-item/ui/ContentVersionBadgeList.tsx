import type { ComponentProps } from '@solidjs/web';

import { For, omit } from 'solid-js';

import type { BadgeProps } from '@/shared/ui-kit';

import { Badge } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export interface ContentVersionBadgeListProps {
  items: string[];
  badgeProps?: BadgeProps;
}

export const ContentVersionBadgeList = (
  props: ComponentProps<'div'> & ContentVersionBadgeListProps,
) => {
  const others = omit(props, 'items', 'badgeProps', 'class');

  return (
    <div class={cn('gap-1 flex flex-wrap', props.class)} {...others}>
      <For each={props.items}>
        {(item) => (
          <Badge variant='secondary' {...props.badgeProps}>
            {item}
          </Badge>
        )}
      </For>
    </div>
  );
};
