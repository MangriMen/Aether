import type { ComponentProps } from '@solidjs/web';

import { Show, type Component, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import {
  INSTANCE_SETTINGS_TAB_PROP_KEYS,
  type InstanceSettingsTabProps,
} from '../model/instanceSettingsTabProps';
import { ModpackCard } from './ModpackCard';
import { RepairCard } from './RepairCard';

export type InstallationTabProps = ComponentProps<'div'> &
  InstanceSettingsTabProps;

export const InstallationTab: Component<InstallationTabProps> = (props) => {
  const others = omit(props, ...INSTANCE_SETTINGS_TAB_PROP_KEYS, 'class');

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <RepairCard instance={props.instance} />

      <Show when={props.instance.packInfo}>
        {(packInfo) => (
          <ModpackCard instance={props.instance} packInfo={packInfo()} />
        )}
      </Show>
    </div>
  );
};
