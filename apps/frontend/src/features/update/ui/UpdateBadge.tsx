import { type Component, Show, splitProps, mergeProps } from 'solid-js';

import type { BadgeProps } from '@/shared/ui-kit';

import { Badge } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useAvailableUpdate } from '../lib/useAvailableUpdate';

export type UpdateBadgeProps = BadgeProps & {
  isAbleToShow?: boolean;
};

export const UpdateBadge: Component<UpdateBadgeProps> = (props) => {
  const merged = mergeProps({ isAbleToShow: true }, props);

  const [local, others] = splitProps(merged, ['isAbleToShow', 'class']);

  const { isUpdateAvailable } = useAvailableUpdate();

  return (
    <Show when={local.isAbleToShow && isUpdateAvailable()}>
      <Badge class={cn('size-2 p-0 aspect-square', local.class)} {...others} />
    </Show>
  );
};
