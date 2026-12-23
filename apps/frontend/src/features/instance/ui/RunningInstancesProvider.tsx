import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import {
  listRunningProcesses,
  useRunningProcessesListener,
} from '@/features/process';
import { logError } from '@/shared/log';

import type { RunningInstancesContextValue } from '../model/runningInstancesContext';

import { useLaunchStateListener } from '../api/useLaunchStateListener';
import { createRunningInstancesStore } from '../model/runningInstances';
import { RunningInstancesContext } from '../model/runningInstancesContext';

export type RunningInstancesContextProps = { children?: JSX.Element };

export const RunningInstancesProvider: Component<
  RunningInstancesContextProps
> = (props) => {
  const store = createRunningInstancesStore();

  const context: RunningInstancesContextValue = [
    store.state,
    {
      get: (id) => store.state.instances[id],
      setIsLoading: store.applyLoadingChange,
      refresh: async () => {
        try {
          store.applyProcessSnapshot(await listRunningProcesses());
        } catch (error) {
          logError('Failed to list running processes:', error);
        }
      },
    },
  ];

  useRunningProcessesListener(store.applyProcessUpdate);

  useLaunchStateListener(store.applyLaunchChange);

  return (
    <RunningInstancesContext value={context}>
      {props.children}
    </RunningInstancesContext>
  );
};
