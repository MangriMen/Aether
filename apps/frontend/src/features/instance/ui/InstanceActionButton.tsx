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
    /** For a button that may be gone by the time the focus comes back to it. */
    returnFocusTo?: () => HTMLElement | undefined;
    /** Takes part in the flights between pages, when it can be pressed. */
    flies?: boolean;
  };

export const InstanceActionButton: Component<InstanceActionButtonProps> = (
  props,
) => {
  const others = omit(props, 'instance', 'returnFocusTo', 'flies');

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

  // Every card and row has this button: its name says which instance it is of. Of a not
  // installed one it stays the reason, as the tooltip says it.
  const playName = () =>
    props.instance.installStage === 'not_installed'
      ? playLabel()
      : t('instance.launchNamed', { name: props.instance.name });

  const handleLaunch = (e: MouseEvent) => {
    e.stopPropagation();

    // Not the focused element: in WebKit a click does not focus a button.
    const pressed = e.currentTarget as HTMLElement;
    launchInstance(props.returnFocusTo ?? (() => pressed));
  };

  const handleStop = (e: MouseEvent) => {
    e.stopPropagation();
    stopInstance();
  };

  const flight = () =>
    props.flies && control() !== 'blocked' ? 'action' : undefined;

  return (
    <Show
      when={control() !== 'stop'}
      fallback={
        <InstanceStopButton
          aria-label={t('instance.stopNamed', { name: props.instance.name })}
          data-flight={flight()}
          onClick={handleStop}
          {...others}
        />
      }
    >
      <InstancePlayButton
        label={playLabel()}
        aria-label={playName()}
        loading={isBusy()}
        disabled={control() === 'blocked' && !isBusy()}
        data-flight={flight()}
        onClick={handleLaunch}
        {...others}
      />
    </Show>
  );
};
