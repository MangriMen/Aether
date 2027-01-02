import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import {
  getInstanceIconProps,
  InstanceIcon,
  InstanceIsland,
  InstanceMetaLine,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { cn } from '@/shared/utils';

import { HeaderButtons } from './HeaderButtons';
import { HeaderName } from './HeaderName';

export type HeaderProps = ComponentProps<'div'> & {
  instance: Instance;
};

export const Header: Component<HeaderProps> = (props) => {
  const others = omit(props, 'instance', 'class');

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
      {/* An own picture stays the picture of the instance, beside its island. Without one, the
          cube stands in for the island where there is no room for it. */}
      <InstanceIcon
        data-flight='picture'
        class={cn('size-16', {
          'min-[900px]:hidden': !props.instance.iconPath,
        })}
        {...getInstanceIconProps(props.instance)}
        alt=''
      />
      <div class='min-w-0 gap-1 flex flex-1 flex-col'>
        <HeaderName name={props.instance.name} />
        <InstanceMetaLine instance={props.instance} />
      </div>
      {/* Not on a narrow window, where the name needs the room. */}
      <InstanceIsland
        data-flight='island'
        class='h-full max-w-[30%] max-[900px]:hidden'
        id={props.instance.id}
        cubeSeed={props.instance.cubeSeed}
        installStage={props.instance.installStage}
        timePlayed={props.instance.timePlayed}
        isPlaying={get(props.instance.id)?.isRunning}
      />
      <HeaderButtons instance={props.instance} />
    </div>
  );
};
