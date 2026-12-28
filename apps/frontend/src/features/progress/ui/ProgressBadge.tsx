import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

export type ProgressBadgeProps = ComponentProps<'div'> & {
  /** The badge stands still without it: a spinning one keeps the webview drawing. */
  isSpinning: boolean;
};

export const ProgressBadge: Component<ProgressBadgeProps> = (props) => {
  const others = omit(props, 'class', 'isSpinning');

  return (
    <div
      class={cn(
        `
          relative h-2 w-full overflow-hidden rounded-md border
          border-secondary-foreground/5
        `,
        props.class,
      )}
      data-spinning={props.isSpinning ? '' : undefined}
      {...others}
    >
      <div class='size-full bg-secondary/secondary' />
      <div
        class={cn(
          `
            absolute -top-4.5 -left-5.5 aspect-square w-[130%]
            rounded-[110%_30%_80%_20%/40%_90%_40%_60%] bg-progress
            [animation-duration:12s]
          `,
          { 'animate-spin': props.isSpinning },
        )}
      />
    </div>
  );
};
