import {
  createMemo,
  type Component,
  Show,
  splitProps,
  mergeProps,
} from 'solid-js';

import type { BadgeProps } from '@/shared/ui-kit';

import { loadedData } from '@/shared/query';
import { Badge } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useCheckUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';

export type UpdateBadgeProps = BadgeProps & {
  isAbleToShow?: boolean;
};

export const UpdateBadge: Component<UpdateBadgeProps> = (props) => {
  const merged = mergeProps({ isAbleToShow: true }, props);

  const [local, others] = splitProps(merged, ['isAbleToShow', 'class']);

  const update = useCheckUpdate();

  const isUpdateAvailable = createMemo(() => {
    const data = loadedData(update);

    return data ? checkIsUpdateAvailable(data) : false;
  });

  return (
    <Show when={local.isAbleToShow && isUpdateAvailable()}>
      <Badge class={cn('size-2 p-0 aspect-square', local.class)} {...others} />
    </Show>
  );
};
