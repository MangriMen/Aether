import type { Component } from 'solid-js';

import { Button } from './Button';
import { useUiKitLabels } from './UiKitLabels';

export interface ToastOverflowControlsProps {
  foldedCount: number;
  onExpand: (event: MouseEvent) => void;
  onCloseAll: () => void;
}

export const ToastOverflowControls: Component<ToastOverflowControlsProps> = (
  props,
) => {
  const labels = useUiKitLabels();

  return (
    <div
      class='
        mr-4 gap-1 rounded-lg bg-popover p-1 text-popover-foreground shadow-lg
        pointer-events-auto flex shrink-0 self-end border
      '
    >
      {props.foldedCount > 0 && (
        <Button size='sm' variant='ghost' onClick={props.onExpand}>
          {labels.moreNotifications(props.foldedCount)}
        </Button>
      )}
      <Button size='sm' variant='ghost' onClick={props.onCloseAll}>
        {labels.closeAll}
      </Button>
    </div>
  );
};
