import { For, type Component } from 'solid-js';

import { Skeleton } from '@/shared/ui-kit';

import { CONTENT_CARD_CLASS } from '../model/contentCardLayout';

const SKELETON_ITEMS = Array.from({ length: 6 });

export const ContentListSkeleton: Component = () => (
  <For each={SKELETON_ITEMS}>{() => <ContentListItemSkeleton />}</For>
);

const ContentListItemSkeleton: Component = () => (
  <div class={CONTENT_CARD_CLASS} aria-hidden='true'>
    <Skeleton radius={8} width={80} height={80} />
    <div class='gap-2 flex flex-col'>
      <Skeleton radius={4} height={20} width={240} />
      <Skeleton radius={4} height={20} />
      <div class='mt-auto'>
        <Skeleton radius={4} height={24} width={200} />
      </div>
    </div>
    <div class='flex flex-col items-end justify-between'>
      <Skeleton radius={4} height={20} width={64} />
      <Skeleton radius={6} height={32} width={104} />
    </div>
  </div>
);
