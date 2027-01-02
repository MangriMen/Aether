import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { cn } from '@/shared/utils';

export type CreatePanelProps = {
  /** The color of the cube, or a grey one; it washes the panel. */
  color: string;
  title: string;
  subtitle: string;
  /** The buttons over the picture. */
  actions?: JSX.Element;
  /** The picture. */
  children: JSX.Element;
  class?: string;
};

/** The side of the dialog that shows what is being made. */
export const CreatePanel: Component<CreatePanelProps> = (props) => (
  <div
    class={cn(
      `
        gap-2 bg-linear-to-b from-(--panel-color)/30 to-(--panel-color)/10
        dark:from-(--panel-color)/26 dark:to-(--panel-color)/8
        flex min-h-0 min-w-0 flex-col
      `,
      props.class,
    )}
    style={{ '--panel-color': props.color }}
  >
    {/* As high as the title beside it, whose line the buttons share. A little wider than the
        rest: the two of them have to fit into the narrowest panel. */}
    <div class='-mx-1 h-9 flex shrink-0 items-center justify-between'>
      {props.actions}
    </div>
    <div class='flex grow items-center justify-center'>{props.children}</div>
    {/* On the line of the icons of the buttons above. */}
    <div class='pl-1.5 w-full shrink-0'>
      <p class='instance-name line-clamp-3 text-lg wrap-anywhere'>
        {props.title}
      </p>
      <p class='text-sm mt-1 text-muted-foreground'>{props.subtitle}</p>
    </div>
  </div>
);
