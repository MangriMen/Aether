import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Polymorphic } from '@kobalte/core/polymorphic';
import { Match, merge, Show, Switch, omit } from 'solid-js';

import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { cn } from '@/shared/utils';

import { type Instance } from '../model/instance';
import {
  getInstanceCardClass,
  getInstanceCardIconClass,
  type InstanceView,
} from '../model/instanceCardClass';
import { getInstanceIconProps } from '../model/instanceIconProps';
import { InstanceIcon } from './InstanceIcon';
import { InstanceNotInstalledBadge } from './InstanceNotInstalledBadge';
import { InstanceRowActivity } from './InstanceRowActivity';
import { InstanceTitle } from './InstanceTitle';

export type InstanceCardProps = {
  instance: Instance;
  view?: InstanceView;
  isLoading?: boolean;
  isRunning?: boolean;
  class?: string;
};

export const InstanceCard = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, InstanceCardProps>,
) => {
  const merged = merge({ as: 'button' }, props);

  const others = omit(
    merged,
    'instance',
    'view',
    'isLoading',
    'isRunning',
    'class',
  );

  const isRow = () => props.view === 'rows';

  // In a row the play button has the right edge, so the mark moves to the picture.
  const markClass = () =>
    cn('size-2.5 absolute rounded-full', {
      'top-2 right-2': !isRow(),
      'top-1 left-9': isRow(),
    });

  return (
    <Polymorphic
      class={cn(props.class, getInstanceCardClass(props.view))}
      {...others}
    >
      <InstanceIcon
        data-flight='picture'
        class={cn(getInstanceCardIconClass(props.view), '[&>img]:min-h-0')}
        {...getInstanceIconProps(props.instance)}
      />
      <InstanceTitle
        class='select-none'
        isRow={isRow()}
        name={props.instance.name}
        loader={MOD_LOADER_NAMES[props.instance.loader]}
        gameVersion={props.instance.gameVersion}
      />
      <Show
        when={isRow()}
        fallback={
          <Show when={props.instance.installStage === 'not_installed'}>
            <InstanceNotInstalledBadge />
          </Show>
        }
      >
        <InstanceRowActivity
          installStage={props.instance.installStage}
          lastPlayed={props.instance.lastPlayed}
          timePlayed={props.instance.timePlayed}
        />
      </Show>
      <Switch>
        <Match when={props.isLoading}>
          <div class={cn(markClass(), 'animate-pulse bg-warning fade-in-0')} />
        </Match>
        <Match when={props.isRunning}>
          <div class={cn(markClass(), 'bg-success')} />
        </Match>
      </Switch>
    </Polymorphic>
  );
};
