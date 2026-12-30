import type { Component } from 'solid-js';

import { Show } from 'solid-js';

export type ProgressNoteProps = {
  message: string | null | undefined;
  /** The instance the work is for, where the title does not name it. */
  place: string | undefined;
  isFailed: boolean;
};

/** The second line of a task: where it goes on and how. An error is shown whole. */
export const ProgressNote: Component<ProgressNoteProps> = (props) => {
  const separator = () => (props.place && props.message ? ' · ' : '');

  return (
    <Show
      when={props.isFailed}
      fallback={
        <span class='text-muted-foreground flex min-w-0'>
          {/* A long name gives way to the stage. */}
          <Show when={props.place}>
            <span class='truncate'>{props.place}</span>
            <span class='shrink-0 whitespace-pre'>{separator()}</span>
          </Show>
          <span class={props.place ? 'shrink-0' : 'truncate'}>
            {props.message}
          </span>
        </span>
      }
    >
      <span class='min-w-0 text-destructive-soft-foreground wrap-anywhere'>
        {props.place}
        {separator()}
        {props.message}
      </span>
    </Show>
  );
};
