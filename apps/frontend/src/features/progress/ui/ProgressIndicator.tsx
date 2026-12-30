import type { Component } from 'solid-js';

import IconAlert from '~icons/mdi/alert-circle';
import IconCheck from '~icons/mdi/check-circle';
import IconDownload from '~icons/mdi/download';
import { Show } from 'solid-js';

import { cn } from '@/shared/utils';

export type ProgressIndicatorProps = {
  text: string;
  textRef: (element: HTMLElement) => void;
  /** Filled and written as a percent, 0 to 100; `null` when nothing counts it. */
  percent: number | null;
  /** The number at the right end; 0 hides it. */
  count: number;
  hasError: boolean;
  /** The button itself is red, so the sign takes the color of the text. */
  isFailed: boolean;
  isDone: boolean;
  /** Only the number is left; the rest fades out while the button narrows. */
  isCollapsed: boolean;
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
    <span
      data-progress-line=''
      class={cn(
        `
          gap-2 duration-small relative flex min-w-0 flex-1 items-center
          overflow-hidden transition-opacity
        `,
        { 'opacity-0': props.isCollapsed },
      )}
    >
      <span class='gap-1.5 flex min-w-0 flex-1 items-center'>
        <Show when={props.hasError}>
          <IconAlert
            data-error-sign=''
            class={cn('shrink-0', {
              'text-destructive-soft-foreground': !props.isFailed,
            })}
          />
        </Show>
        <Show when={props.isDone}>
          <IconCheck class='shrink-0' />
        </Show>
        <span ref={props.textRef} class='truncate'>
          {props.text}
        </span>
      </span>
      <Show when={props.percent !== null}>
        <span class='shrink-0 tabular-nums'>{props.percent}%</span>
      </Show>
    </span>
    <Show when={props.count > 0}>
      <span class='gap-1 relative flex shrink-0 items-center tabular-nums'>
        <IconDownload class='shrink-0' />
        {props.count}
      </span>
    </Show>
  </>
);
