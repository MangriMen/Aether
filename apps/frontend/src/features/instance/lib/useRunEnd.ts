import { createEffect } from 'solid-js';

import type { RunningInstancesContextValue } from '../model/runningInstancesContext';

import { isSameRun } from '../model/runningInstances';

type Running = ReturnType<RunningInstancesContextValue[1]['get']>;

/**
 * Calls `onEnd` once the game or the launch that goes on now is over, also when another one
 * has taken its place. Returns whether it still goes on.
 */
export const useRunEnd = (
  current: () => Running,
  /** Of the game as it was first seen; none for a launch that has no game yet. */
  startedProcessId: string | undefined,
  onEnd: () => void,
) => {
  let processId = startedProcessId;

  createEffect(
    () => {
      const running = current();

      return {
        goesOn: isSameRun(processId, running),
        processId: running?.processId,
      };
    },
    (state) => {
      if (!state.goesOn) {
        onEnd();
        return;
      }

      // The launch has its game now: the next one will not be this one.
      processId ??= state.processId;
    },
  );

  return () => isSameRun(processId, current());
};
