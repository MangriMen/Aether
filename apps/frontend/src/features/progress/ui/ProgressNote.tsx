import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { CombinedTooltip, useIsOverflow } from '@/shared/ui-kit';

export type ProgressNoteProps = {
  message: string | null | undefined;
  /** The instance the work is for, where the title does not name it. */
  place: string | undefined;
  isFailed: boolean;
};

/** The second line of a task: where it goes on and how. An error is shown whole. */
export const ProgressNote: Component<ProgressNoteProps> = (props) => {
  const [isPlaceOverflowed, placeRef, updatePlaceOverflow] = useIsOverflow();

  const separator = () => (props.place && props.message ? ' · ' : '');

  return (
    <Show
      when={props.isFailed}
      fallback={
        <span class='text-muted-foreground flex min-w-0'>
          {/* A long name gives way to the stage. */}
          <Show when={props.place}>
            <CombinedTooltip
              label={props.place}
              as='span'
              ref={placeRef}
              onPointerEnter={updatePlaceOverflow}
              disableTooltip={!isPlaceOverflowed()}
              class='truncate'
            >
              {props.place}
            </CombinedTooltip>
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
