import type { Component } from 'solid-js';

import IconAlert from '~icons/mdi/alert-circle';
import IconCheck from '~icons/mdi/check-circle';
import { Show } from 'solid-js';

export type ProgressIndicatorProps = {
  text: string;
  /** Filled and written as a percent, 0 to 100; `null` when nothing counts it. */
  percent: number | null;
  /** The tasks at work besides the named one. */
  more: number;
  hasError: boolean;
  isDone: boolean;
};

/** What the button of the tasks shows: the fill of its background is the progress. */
export const ProgressIndicator: Component<ProgressIndicatorProps> = (props) => (
  <>
    <Show when={props.percent !== null}>
      <span
        aria-hidden='true'
        data-progress-fill=''
        class='
          inset-0 bg-primary/20 duration-small pointer-events-none absolute
          transition-transform
        '
        style={{ transform: `translateX(${(props.percent ?? 0) - 100}%)` }}
      />
    </Show>
    <span class='gap-1.5 relative flex min-w-0 flex-1 items-center'>
      <Show when={props.hasError}>
        {/* The backdrop fills the sign in the middle: the colour of the disc
            alone is too faint on some themes. */}
        <IconAlert class='bg-destructive-foreground text-destructive shrink-0 rounded-full' />
      </Show>
      <Show when={props.isDone}>
        <IconCheck class='shrink-0' />
      </Show>
      <span class='truncate'>{props.text}</span>
    </span>
    <Show when={props.percent !== null}>
      <span class='relative shrink-0 tabular-nums'>{props.percent}%</span>
    </Show>
    <Show when={props.more > 0}>
      <span class='relative shrink-0 tabular-nums'>+{props.more}</span>
    </Show>
  </>
);
