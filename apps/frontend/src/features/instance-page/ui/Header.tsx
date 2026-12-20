import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import {
  InstanceActionButton,
  InstanceHeaderInfo,
  InstanceIcon,
  type Instance,
} from '@/features/instance';

import { OpenFolderButton } from './OpenFolderButton';
import { SettingsButton } from './SettingsButton';

export type HeaderProps = ComponentProps<'div'> & {
  instance: Instance;
  instancePath?: string;
};

export const Header: Component<HeaderProps> = (props) => {
  const others = omit(props, 'instance', 'instancePath', 'class');

  return (
    <div class='gap-6 flex' {...others}>
      <div class='gap-3 flex overflow-hidden'>
        <InstanceIcon src={props.instance.iconPath ?? undefined} />
        <InstanceHeaderInfo class='w-full' instance={props.instance} />
      </div>
      <div class='gap-2 ml-auto flex items-center'>
        <InstanceActionButton class='w-20' instance={props.instance} />
        <OpenFolderButton instancePath={props.instancePath} />
        <SettingsButton instanceId={props.instance.id} />
      </div>
    </div>
  );
};
