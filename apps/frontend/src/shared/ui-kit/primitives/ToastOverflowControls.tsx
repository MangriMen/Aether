import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { Button } from './Button';
import { useUiKitLabels } from './UiKitLabels';

export interface ToastOverflowControlsProps {
  isExpanded: boolean;
  foldedCount: number;
  onToggle: (event: MouseEvent) => void;
  onCloseAll: () => void;
}

export const ToastOverflowControls: Component<ToastOverflowControlsProps> = (
  props,
) => {
  const labels = useUiKitLabels();

  return (
    // The buttons take no focus from the mouse: they go away when used, and a focused element
    // that goes away starts the timers under the pointer.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      onMouseDown={(event) => event.preventDefault()}
      class='
        mr-4 gap-1 rounded-lg bg-popover p-1 text-popover-foreground shadow-lg
        pointer-events-auto flex shrink-0 self-end border
      '
    >
      {/* One button for both: the keyboard focus stays on it when the list is opened or folded. */}
      <Show when={props.isExpanded || props.foldedCount > 0}>
        <Button size='sm' variant='ghost' onClick={props.onToggle}>
          {props.isExpanded
            ? labels.collapse
            : labels.moreNotifications(props.foldedCount)}
        </Button>
      </Show>
      <Button size='sm' variant='ghost' onClick={props.onCloseAll}>
        {labels.closeAll}
      </Button>
    </div>
  );
};
