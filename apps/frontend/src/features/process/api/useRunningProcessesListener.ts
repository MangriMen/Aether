import {
  processCommands,
  processEvents,
  useSnapshotListener,
} from '@/platform/ipc';
import { logDebug } from '@/shared/log';

import { getRunningState } from '../model/processEventEffects';

export type RunningProcessUpdate = {
  instanceId: string;
  processId: string;
  isRunning: boolean;
  /** Started by an earlier launcher. */
  adopted?: boolean;
};

/** The game processes that run now. */
export const listRunningProcesses = async () => {
  const processes = await processCommands.list();

  return processes.map((process) => ({
    instanceId: process.instanceId,
    processId: process.uuid,
    adopted: process.adopted,
  }));
};

/**
 * Running game processes: the ones already running on mount (the webview may have been
 * reloaded while a game runs), then live process events.
 */
export const useRunningProcessesListener = (
  callback: (update: RunningProcessUpdate) => void,
) => {
  useSnapshotListener(processEvents.processEventDto, {
    onEvent: (e) => {
      logDebug('[EVENT][DEBUG]', e);

      const event = e.payload;
      const isRunning = getRunningState(event);

      if (isRunning === undefined) {
        return undefined;
      }

      callback({
        instanceId: event.instanceId,
        processId: event.processId,
        isRunning,
        adopted: event.event === 'adopted',
      });

      return event.instanceId;
    },
    load: listRunningProcesses,
    keyOf: (process) => process.instanceId,
    apply: (process) => callback({ ...process, isRunning: true }),
    // Later process events repair the state, but a running game may show as stopped until then.
    errorMessage: 'Failed to list running processes:',
  });
};
