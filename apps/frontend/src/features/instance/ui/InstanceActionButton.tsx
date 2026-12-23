import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import type { Instance } from '../model/instance';

import { useInstanceActions } from '../lib/useInstanceActions';
import { isInstalled } from '../model/installStage';
import { useRunningInstancesContext } from '../model/runningInstancesContext';
import { InstancePlayButton } from './InstancePlayButton';
import { InstanceStopButton } from './InstanceStopButton';

export type InstanceActionButtonProps = IconButtonProps & {
  instance: Instance;
};

export const InstanceActionButton: Component<InstanceActionButtonProps> = (
  props,
) => {
  const others = omit(props, 'instance');

  const [context] = useRunningInstancesContext();
  const runningInstance = createMemo(
    () => context.instances[props.instance.id],
  );

  const { launch: launchInstance, stop: stopInstance } = useInstanceActions();

  const isInstanceInstalled = createMemo(() =>
    isInstalled(props.instance.installStage),
  );

  const isInstanceInstalling = createMemo(
    () => props.instance.installStage === 'installing',
  );

  const isPlayButtonLoading = createMemo(
    () => isInstanceInstalling() || runningInstance()?.isLoading,
  );

  // A launch is called off while it waits for the game; an install it started has its own
  // progress, and is not called off by this button.
  const isStopButton = createMemo(
    () =>
      runningInstance()?.isRunning ||
      (runningInstance()?.isLaunching && !isInstanceInstalling()),
  );

  const isPlayButtonDisabled = createMemo(
    () =>
      !isInstanceInstalled() ||
      runningInstance()?.isRunning ||
      runningInstance()?.isLoading,
  );

  const handleLaunch = (e: MouseEvent) => {
    e.stopPropagation();
    launchInstance(props.instance);
  };

  const handleStop = (e: MouseEvent) => {
    e.stopPropagation();
    void stopInstance(props.instance);
  };

  return (
    <Show
      when={!isStopButton()}
      fallback={<InstanceStopButton onClick={handleStop} {...others} />}
    >
      <InstancePlayButton
        loading={isPlayButtonLoading()}
        disabled={isPlayButtonDisabled()}
        onClick={handleLaunch}
        {...others}
      />
    </Show>
  );
};
