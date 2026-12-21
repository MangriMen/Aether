import { createMemo, For, type Component, omit } from 'solid-js';

import type { SkeletonRootProps } from '../primitives/Skeleton';

import { Skeleton } from '../primitives/Skeleton';

export type SkeletonListProps = SkeletonRootProps & {
  itemsCount: number;
};

export const SkeletonList: Component<SkeletonListProps> = (props) => {
  const others = omit(props, 'itemsCount');

  const items = createMemo(() =>
    Array.from({ length: props.itemsCount }, (_, index) => index),
  );

  return (
    <>
      <For each={items()}>{() => <Skeleton visible {...others} />}</For>
    </>
  );
};
