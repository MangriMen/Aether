import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import type { CombinedTooltipProps, IconButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';

import type { Instance } from '../model/instance';

import { useLaunchControl } from '../lib/useLaunchControl';
import { InstancePlayButton } from './InstancePlayButton';
import { InstanceStopButton } from './InstanceStopButton';

export type InstanceActionButtonProps = IconButtonProps &
  Pick<ComponentProps<'button'>, 'onKeyDown'> &
  // Where the tooltip goes: it goes to the button that is shown, Play or Stop.
  Pick<CombinedTooltipProps, 'placement'> & {
    instance: Instance;
  };

export const InstanceActionButton: Component<InstanceActionButtonProps> = (
  props,
) => {
  const others = omit(props, 'instance');

  const {
    control,
    isBusy,
    launch: launchInstance,
    stop: stopInstance,
  } = useLaunchControl(() => props.instance);

  const [{ t }] = useTranslation();

  // A blocked button has to say why; an install or a launch in progress shows itself.
  const playLabel = createMemo(() =>
    props.instance.installStage === 'not_installed'
      ? t('instance.launchNotInstalled')
      : t('instance.launch'),
  );

  const handleLaunch = (e: MouseEvent) => {
    e.stopPropagation();
    launchInstance();
  };

  const handleStop = (e: MouseEvent) => {
    e.stopPropagation();
    stopInstance();
  };

  return (
    <Show
      when={control() !== 'stop'}
      fallback={<InstanceStopButton onClick={handleStop} {...others} />}
    >
      <InstancePlayButton
        label={playLabel()}
        loading={isBusy()}
        disabled={control() === 'blocked'}
        onClick={handleLaunch}
        {...others}
      />
    </Show>
  );
};
