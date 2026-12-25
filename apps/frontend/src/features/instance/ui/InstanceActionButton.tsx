import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import type { Instance } from '../model/instance';

import { useInstanceActions } from '../lib/useInstanceActions';
import { isInstallRunning } from '../model/installStage';
import { getLaunchControl } from '../model/runningInstances';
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

  const [, { get }] = useRunningInstancesContext();
  const runningInstance = createMemo(() => get(props.instance.id));

  const { launch: launchInstance, stop: stopInstance } = useInstanceActions();

  const control = createMemo(() =>
    getLaunchControl(props.instance.installStage, runningInstance()),
  );

  const isPlayButtonLoading = createMemo(
    () =>
      isInstallRunning(props.instance.installStage) ||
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
      when={control() !== 'stop'}
      fallback={<InstanceStopButton onClick={handleStop} {...others} />}
    >
      <InstancePlayButton
        loading={isPlayButtonLoading()}
        disabled={control() === 'blocked'}
        onClick={handleLaunch}
        {...others}
      />
    </Show>
  );
};
