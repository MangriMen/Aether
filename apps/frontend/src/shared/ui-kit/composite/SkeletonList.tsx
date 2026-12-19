import { createMemo, For, splitProps, type Component } from 'solid-js';

import type { SkeletonRootProps } from '../primitives/Skeleton';

import { Skeleton } from '../primitives/Skeleton';

export type SkeletonListProps = SkeletonRootProps & {
  itemsCount: number;
};

export const SkeletonList: Component<SkeletonListProps> = (props) => {
  const [local, others] = splitProps(props, ['itemsCount']);

  const items = createMemo(() =>
    Array.from({ length: local.itemsCount }, (_, index) => index),
  );

  return (
    <>
      <For each={items()}>{() => <Skeleton visible {...others} />}</For>
    </>
  );
};
