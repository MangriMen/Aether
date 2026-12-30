import type { Component } from 'solid-js';

import IconMdiLoading from '~icons/mdi/loading';
import IconMdiPlay from '~icons/mdi/play';
import IconMdiStop from '~icons/mdi/stop';
import { Match, Switch } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Instance } from '../model/instance';

import { useLaunchControl } from '../lib/useLaunchControl';

export type InstanceLaunchTextButtonProps = {
  instance: Instance;
  class?: string;
};

/**
 * Play and Stop with their words. One button for both, so that the focus stays on it when the
 * one becomes the other.
 */
export const InstanceLaunchTextButton: Component<
  InstanceLaunchTextButtonProps
> = (props) => {
  const [{ t }] = useTranslation();

  const { control, isBusy, launch, stop } = useLaunchControl(
    () => props.instance,
  );

  const isStop = () => control() === 'stop';

  return (
    <Button
      size='sm'
      variant={isStop() ? 'destructive' : 'success'}
      class={cn('gap-1.5', props.class)}
      disabled={!isStop() && (isBusy() || control() === 'blocked')}
      aria-busy={!isStop() && isBusy() ? 'true' : undefined}
      // Flies between the home page and the page of the instance, when it can be pressed.
      data-flight={control() === 'blocked' ? undefined : 'action'}
      onClick={(e: MouseEvent) => {
        const pressed = e.currentTarget as HTMLElement;

        if (isStop()) {
          stop();
        } else {
          launch(() => pressed);
        }
      }}
    >
      <Switch fallback={<IconMdiPlay aria-hidden='true' />}>
        <Match when={isStop()}>
          <IconMdiStop aria-hidden='true' />
        </Match>
        <Match when={isBusy()}>
          <IconMdiLoading class='animate-spin' aria-hidden='true' />
        </Match>
      </Switch>
      {isStop() ? t('instance.stop') : t('instance.launch')}
    </Button>
  );
};
