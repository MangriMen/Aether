import type { RunningInstancesContextValue } from '@/features/instance';

export type RunningGameState = { isLoading: boolean; isRunning: boolean };

/** The running instances context over the given state, with actions that do nothing. Nothing runs by default. */
export const runningInstancesValue = (
  state: RunningInstancesContextValue[0] = { instances: {} },
): RunningInstancesContextValue => [
  state,
  {
    get: (id) => state.instances[id],
    setIsLoading: () => undefined,
    refresh: () => Promise.resolve(),
  },
];
