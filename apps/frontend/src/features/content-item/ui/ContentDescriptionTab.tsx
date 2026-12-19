import type { ComponentProps } from '@solidjs/web';

import { Show, splitProps, type Component } from 'solid-js';

import { MarkdownRenderer } from '@/shared/markdown';
import { cn } from '@/shared/utils';

import type { ContentItemPageTabProps } from '../model/contentItemPageTabs';

export type ContentDescriptionTabProps = ComponentProps<'div'> &
  ContentItemPageTabProps;

export const ContentDescriptionTab: Component<ContentDescriptionTabProps> = (
  props,
) => {
  const [local, others] = splitProps(props, ['item', 'class']);

  return (
    <div class={cn('', local.class)} {...others}>
      <Show when={local.item?.longDescription}>
        {(description) => (
          <div class='rounded-md bg-card/card max-w-full overflow-auto border'>
            <MarkdownRenderer class='p-4' children={description()} />
          </div>
        )}
      </Show>
    </div>
  );
};
