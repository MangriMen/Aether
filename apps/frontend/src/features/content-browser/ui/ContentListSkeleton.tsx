import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, For, splitProps } from 'solid-js';

import { Skeleton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type ContentListSkeletonProps = ComponentProps<'div'>;

export const ContentListSkeleton: Component<ContentListSkeletonProps> = (
  props,
) => {
  const [local, others] = splitProps(props, ['class']);

  const items = createMemo(() => {
    return Array.from({ length: 3 }, () => 0);
  });

  return (
    <div
      class={cn('gap-3 flex flex-col overflow-y-auto', local.class)}
      {...others}
    >
      <For each={items()}>{() => <ContentListItemSkeleton />}</For>
    </div>
  );
};

const ContentListItemSkeleton: Component<ComponentProps<'div'>> = (props) => {
  const [local, others] = splitProps(props, ['class']);

  return (
    <div
      class={cn('gap-2 rounded-md bg-card/card p-3 flex border', local.class)}
      {...others}
    >
      <Skeleton class='border' radius={8} width={96} height={96} />
      <div class='gap-2 text-muted-foreground flex flex-col'>
        <span class='gap-2 text-lg font-bold text-foreground inline-flex'>
          <Skeleton radius={4} height={24} width={240} />
        </span>
        <Skeleton radius={4} height={24} width={400} />
      </div>
    </div>
  );
};
