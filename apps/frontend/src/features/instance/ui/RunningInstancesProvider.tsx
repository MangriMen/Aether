import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { useRunningProcessesListener } from '@/features/process';
import { processCommands } from '@/platform/ipc';
import { logError } from '@/shared/log';

import type { Instance } from '../model/instance';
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
      get: (context: RunningInstancesContextValue[0], id: Instance['id']) => {
        return context.instances[id];
      },
      setIsLoading: store.applyLoadingChange,
      refresh: async () => {
        try {
          const processes = await processCommands.list();

          store.applyProcessSnapshot(
            processes.map((p) => ({
              instanceId: p.instanceId,
              processId: p.uuid,
              adopted: p.adopted,
            })),
          );
        } catch (error) {
          logError('Failed to list running processes:', error);
        }
      },
    },
  ];

  useRunningProcessesListener(store.applyProcessUpdate);

  useLaunchStateListener(store.applyLaunchChange);

  return (
    <RunningInstancesContext.Provider value={context}>
      {props.children}
    </RunningInstancesContext.Provider>
  );
};
