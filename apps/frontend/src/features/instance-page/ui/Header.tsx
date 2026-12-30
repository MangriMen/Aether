import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit, Show } from 'solid-js';

import {
  getInstanceIconProps,
  INSTANCE_ROUTES,
  InstanceIcon,
  InstanceIsland,
  InstanceLaunchTextButton,
  InstanceMetaLine,
  InstanceMoreButton,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { HeaderName } from './HeaderName';

export type HeaderProps = ComponentProps<'div'> & {
  instance: Instance;
};

export const Header: Component<HeaderProps> = (props) => {
  const others = omit(props, 'instance', 'class');

  const [{ t }] = useTranslation();
  const [, { get }] = useRunningInstancesContext();

  return (
    <div
      class={cn(
        'h-18 [@media(min-height:600px)]:h-21 gap-4 flex shrink-0 items-center',
        props.class,
      )}
      data-flight-scope={props.instance.id}
      {...others}
    >
      {/* An own picture stays the picture of the instance, beside its island. */}
      <Show when={props.instance.iconPath}>
        <InstanceIcon
          data-flight='picture'
          class='size-16'
          {...getInstanceIconProps(props.instance)}
          alt=''
        />
      </Show>
      <div class='min-w-0 gap-1 flex flex-1 flex-col'>
        <HeaderName name={props.instance.name} />
        <InstanceMetaLine instance={props.instance} />
      </div>
      {/* Not on a narrow window, where the name needs the room. */}
      <InstanceIsland
        data-flight='island'
        class='h-full max-w-[30%] max-[900px]:hidden'
        id={props.instance.id}
        installStage={props.instance.installStage}
        timePlayed={props.instance.timePlayed}
        isPlaying={get(props.instance.id)?.isRunning}
      />
      <div class='gap-2 flex shrink-0 items-center'>
        <InstanceLaunchTextButton class='h-10 px-4' instance={props.instance} />
        <InstanceMoreButton
          instance={props.instance}
          label={t('common.moreActions')}
          settingsHref={INSTANCE_ROUTES.INSTANCE_SETTINGS(props.instance.id)}
          buttonProps={{ variant: 'secondary', size: 'lg' }}
        />
      </div>
    </div>
  );
};
