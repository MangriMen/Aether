import type { JSX } from '@solidjs/web';

import { RunningInstancesContext } from '@/features/instance';

import {
  runningInstancesValue,
  type RunningGameState,
} from './runningInstances';

// Apart from the value: this one imports the feature, which some tests replace with a mock.

/** The running instances for views that report on a game: nothing runs unless told. */
export const WithRunningInstances = (props: {
  running?: Record<string, RunningGameState>;
  children: JSX.Element;
}) => (
  <RunningInstancesContext
    value={runningInstancesValue({ instances: props.running ?? {} })}
  >
    {props.children}
  </RunningInstancesContext>
);
