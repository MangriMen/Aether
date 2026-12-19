import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show, splitProps } from 'solid-js';

import { cn } from '@/shared/utils';

export type TitledBlockProps = ComponentProps<'div'> & {
  title?: string;
};

export const TitledBlock: Component<TitledBlockProps> = (props) => {
  const [local, others] = splitProps(props, ['title', 'class', 'children']);

  return (
    <div class={cn('gap-4 flex flex-col', local.class)} {...others}>
      <Show when={local.title}>
        <h2 class='text-2xl font-bold'>{local.title}</h2>
      </Show>
      {local.children}
    </div>
  );
};
