import type { Component } from 'solid-js';

import { untrack } from 'solid-js';

import type { TFunction } from '@/shared/i18n';

import { Button } from '@/shared/ui-kit';

import type { RunningInstancesContextValue } from '../model/runningInstancesContext';

import { useRunEnd } from '../lib/useRunEnd';

export interface RemovalBlockedStopButtonProps {
  current: () => ReturnType<RunningInstancesContextValue[1]['get']>;
  processId: string | undefined;
  onStop: () => void;
  onEnd: () => void;
  t: TFunction;
}

/** The "Stop" of the toast about a refused removal. Watches the game the toast is about. */
export const RemovalBlockedStopButton: Component<
  RemovalBlockedStopButtonProps
> = (props) => {
  const goesOn = untrack(() =>
    useRunEnd(props.current, props.processId, () => props.onEnd()),
  );

  const handleClick = (event: MouseEvent) => {
    event.stopPropagation();

    // The toast may still be leaving when a later game has started.
    if (goesOn()) {
      props.onStop();
    }
  };

  return (
    <Button class='mt-1 w-full' variant='secondary' onClick={handleClick}>
      {props.t('instance.stop')}
    </Button>
  );
};
