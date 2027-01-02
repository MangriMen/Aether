import { createMemo } from 'solid-js';

import type { Instance } from '../model/instance';

import { isInstallRunning } from '../model/installStage';
import { useRemovalQueueContext } from '../model/removalQueueContext';
import { getLaunchControl } from '../model/runningInstances';
import { useRunningInstancesContext } from '../model/runningInstancesContext';
import { useInstanceActions } from './useInstanceActions';

/** What the button that launches and stops an instance offers, and what a press does. */
export const useLaunchControl = (instance: () => Instance) => {
  const [, { get }] = useRunningInstancesContext();
  const running = createMemo(() => get(instance().id));

  const { launch, stop } = useInstanceActions();

  const queue = useRemovalQueueContext();

  const control = createMemo(() => {
    const offered = getLaunchControl(instance().installStage, running());

    // One that waits to be removed with others is not to be launched; a game of it may be
    // stopped all the same.
    return offered === 'play' && queue.isPending(instance().id)
      ? 'blocked'
      : offered;
  });

  const isBusy = createMemo(
    () =>
      isInstallRunning(instance().installStage) ||
      running()?.isLoading === true,
  );

  return {
    control,
    isBusy,
    launch: (returnTo: () => HTMLElement | undefined) =>
      void launch(instance(), returnTo),
    stop: () => void stop(instance()),
  };
};
