import type { RunningInstancesContext } from '@/features/instance';

type RunningInstancesValue = Parameters<
  typeof RunningInstancesContext
>[0]['value'];

export type RunningGameState = { isLoading: boolean; isRunning: boolean };

/** The running instances context with the states only: the update reads no actions. */
export const runningInstancesValue = (state: {
  instances: Record<string, RunningGameState>;
}) => [state, {}] as unknown as RunningInstancesValue;
