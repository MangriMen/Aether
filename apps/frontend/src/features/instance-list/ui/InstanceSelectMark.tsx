import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import type { InstanceCardView } from '@/features/instance';

import { Checkbox } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { SelectableInstance } from '../model/selection';

import { useCardSelection } from '../model/selectionContext';

export type InstanceSelectMarkProps = {
  instance: SelectableInstance;
  place: string;
  view: InstanceCardView;
};

/**
 * The checkbox over a card, for the pointer alone: by the keyboard and to a screen reader the
 * card says itself whether it is selected, and stays one stop.
 */
export const InstanceSelectMark: Component<InstanceSelectMarkProps> = (
  props,
) => {
  const selection = useCardSelection();

  return (
    <Show
      when={
        selection.isEnabled() && (selection.isMode() || !selection.isFrozen())
      }
    >
      <div
        data-select-mark=''
        aria-hidden='true'
        class={cn(
          `
            absolute z-10 flex items-center justify-center opacity-0
            group-hover:opacity-100 group-has-focus-visible:opacity-100
          `,
          {
            'top-2 left-2 p-1': props.view === 'grid',
            // Over the small picture of a row.
            'inset-y-0 left-1.5 w-9': props.view === 'rows',
            'opacity-100': selection.isMode(),
          },
        )}
        // The focus stays where it is, and a Shift press selects no text.
        onMouseDown={(event: MouseEvent) => event.preventDefault()}
        onClick={(event: MouseEvent) => {
          if (event.shiftKey) {
            selection.press(props.instance, props.place, event);
          } else {
            selection.toggle(props.instance, props.place);
          }
        }}
      >
        {/* Opaque: it lies over the picture, which the faint box would be lost on. */}
        <div inert class='bg-popover rounded-sm pointer-events-none flex'>
          <Checkbox checked={selection.isSelected(props.instance)} />
        </div>
      </div>
    </Show>
  );
};
