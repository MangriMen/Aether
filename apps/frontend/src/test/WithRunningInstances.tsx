import type { JSX } from '@solidjs/web';

import { RunningInstancesContext } from '@/features/instance';

import { runningInstancesValue } from './runningInstances';

// Apart from the value: this one imports the feature, which some tests replace with a mock.

/** The running instances with nothing running, for views that report on a game. */
export const WithRunningInstances = (props: { children: JSX.Element }) => (
  <RunningInstancesContext value={runningInstancesValue()}>
    {props.children}
  </RunningInstancesContext>
);
