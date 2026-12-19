import type { ComponentProps } from '@solidjs/web';

import { For, splitProps } from 'solid-js';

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
  const [local, others] = splitProps(props, ['badgeProps', 'class']);

  return (
    <div class={cn('gap-1 flex flex-wrap', local.class)} {...others}>
      <For each={props.items}>
        {(item) => (
          <Badge variant='secondary' {...local.badgeProps}>
            {item}
          </Badge>
        )}
      </For>
    </div>
  );
};
