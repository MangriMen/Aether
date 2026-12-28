import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { cn } from '@/shared/utils';

export type EmptyStateProps = {
  /** A picture above the title */
  media?: JSX.Element;
  title: JSX.Element;
  description?: JSX.Element;
  /** What can be done about it */
  children?: JSX.Element;
  class?: string;
};

/** What a place shows when there is nothing in it, in the middle of the free room. */
export const EmptyState: Component<EmptyStateProps> = (props) => (
  // `m-auto`, not `justify-center`: on a low window the top must stay reachable by scrolling
  <div
    class={cn(
      'gap-3 m-auto flex flex-col items-center text-center',
      props.class,
    )}
  >
    {props.media}
    <p class='text-lg text-muted-foreground'>{props.title}</p>
    <Show when={props.description}>
      <p class='text-sm text-muted-foreground max-w-[36ch]'>
        {props.description}
      </p>
    </Show>
    {props.children}
  </div>
);
