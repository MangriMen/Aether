import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show, omit } from 'solid-js';

import { cn } from '@/shared/utils';

export type TitledBlockProps = ComponentProps<'div'> & {
  title?: string;
};

export const TitledBlock: Component<TitledBlockProps> = (props) => {
  const others = omit(props, 'title', 'class', 'children');

  return (
    <div class={cn('gap-4 flex flex-col', props.class)} {...others}>
      <Show when={props.title}>
        <h2 class='text-2xl font-bold'>{props.title}</h2>
      </Show>
      {props.children}
    </div>
  );
};
