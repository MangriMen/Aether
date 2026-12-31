import type { ParentComponent } from 'solid-js';

import { Show } from 'solid-js';

import { cn } from '@/shared/utils';

export type RemovalUnfoldProps = {
  isOpen: boolean;
  /** How the part gives up its height in a low window. */
  class: string;
};

/**
 * A part of the question about a removal that may come and go while it is open. Unfolds, so
 * that the buttons of the dialog glide and do not jump, and is read out when it appears.
 */
export const RemovalUnfold: ParentComponent<RemovalUnfoldProps> = (props) => (
  <div
    class={cn(
      'grid transition-[grid-template-rows] duration-200',
      {
        'grid-rows-[0fr]': !props.isOpen,
        'grid-rows-[1fr]': props.isOpen,
      },
      props.class,
    )}
    aria-live='polite'
  >
    <div class='min-h-0 flex flex-col overflow-hidden'>
      <Show when={props.isOpen}>{props.children}</Show>
    </div>
  </div>
);
