import { type Component, Show, omit } from 'solid-js';

import type { BadgeProps } from '@/shared/ui-kit';

import { Badge } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useAvailableUpdate } from '../lib/useAvailableUpdate';

export type UpdateBadgeProps = BadgeProps;

export const UpdateBadge: Component<UpdateBadgeProps> = (props) => {
  const others = omit(props, 'class');

  const { isUpdateAvailable } = useAvailableUpdate();

  return (
    <Show when={isUpdateAvailable()}>
      <Badge class={cn('size-2 p-0 aspect-square', props.class)} {...others} />
    </Show>
  );
};
