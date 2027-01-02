import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiPlay from '~icons/mdi/play';
import IconMdiStop from '~icons/mdi/stop';
import { createMemo, omit } from 'solid-js';

import type { CombinedTooltipProps, IconButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

import type { Instance } from '../model/instance';

import { useLaunchControl } from '../lib/useLaunchControl';

export type InstanceActionButtonProps = IconButtonProps &
  Pick<ComponentProps<'button'>, 'onKeyDown'> &
  Pick<CombinedTooltipProps, 'placement'> & {
    instance: Instance;
    /** For a button that may be gone by the time the focus comes back to it. */
    returnFocusTo?: () => HTMLElement | undefined;
    /** Takes part in the flights between pages, when it can be pressed. */
    flies?: boolean;
  };

/**
 * Play and Stop as icons. One button for both, so that the focus stays on it when the one
 * becomes the other.
 */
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

  const isStop = () => control() === 'stop';

  const handleClick = (e: MouseEvent) => {
    e.stopPropagation();

    if (isStop()) {
      stopInstance();
      return;
    }

    // Not the focused element: in WebKit a click does not focus a button.
    const pressed = e.currentTarget as HTMLElement;
    launchInstance(props.returnFocusTo ?? (() => pressed));
  };

  const flight = () =>
    props.flies && control() !== 'blocked' ? 'action' : undefined;

  return (
    <CombinedTooltip
      as={IconButton}
      label={isStop() ? t('instance.stop') : playLabel()}
      aria-label={
        isStop()
          ? t('instance.stopNamed', { name: props.instance.name })
          : playName()
      }
      variant={isStop() ? 'destructive' : 'success'}
      size='lg'
      icon={isStop() ? IconMdiStop : IconMdiPlay}
      loading={!isStop() && isBusy()}
      disabled={control() === 'blocked' && !isBusy()}
      data-flight={flight()}
      onClick={handleClick}
      {...others}
    />
  );
};
