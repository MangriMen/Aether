import {
  instanceCommands,
  instanceEvents,
  useSnapshotListener,
} from '@/platform/ipc';

/**
 * The launches that have the instances: the ones in progress on mount (the page may have been
 * reloaded while a launch waits for its pre-launch hook), then live events of their start and end.
 */
export const useLaunchStateListener = (
  callback: (instanceId: string, isLaunching: boolean) => void,
) => {
  useSnapshotListener(instanceEvents.instanceEventDto, {
    onEvent: (e) => {
      const { event, instanceId } = e.payload;

      if (event !== 'launch_started' && event !== 'launch_ended') {
        return undefined;
      }

      callback(instanceId, event === 'launch_started');

      return instanceId;
    },
    load: () => instanceCommands.listLaunching(),
    keyOf: (instanceId) => instanceId,
    apply: (instanceId) => callback(instanceId, true),
    // The end of the launch is told by an event all the same, but one begun before the page
    // was reloaded shows as no launch until then.
    errorMessage: 'Failed to list launching instances:',
  });
};
