import { createMemo } from 'solid-js';

import type { Instance } from '../model/instance';

import { isInstallRunning } from '../model/installStage';
import { getLaunchControl } from '../model/runningInstances';
import { useRunningInstancesContext } from '../model/runningInstancesContext';
import { useInstanceActions } from './useInstanceActions';

/** What the button that launches and stops an instance offers, and what a press does. */
export const useLaunchControl = (instance: () => Instance) => {
  const [, { get }] = useRunningInstancesContext();
  const running = createMemo(() => get(instance().id));

  const { launch, stop } = useInstanceActions();

  const control = createMemo(() =>
    getLaunchControl(instance().installStage, running()),
  );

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
