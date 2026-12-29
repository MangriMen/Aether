import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Polymorphic } from '@kobalte/core/polymorphic';
import { Match, merge, Show, Switch, omit } from 'solid-js';

import { isModLoader, MOD_LOADER_NAMES } from '@/features/minecraft';
import { cn } from '@/shared/utils';

import { type Instance } from '../model/instance';
import {
  getInstanceCardClass,
  getInstanceCardIconClass,
  type InstanceView,
} from '../model/instanceCardClass';
import { InstanceIcon } from './InstanceIcon';
import { InstanceRowPlay } from './InstanceRowPlay';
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

  // The stylesheet would capitalize "NeoForge" wrong.
  const loaderName = () =>
    isModLoader(props.instance.loader)
      ? MOD_LOADER_NAMES[props.instance.loader]
      : props.instance.loader;

  return (
    <Polymorphic
      class={cn(props.class, getInstanceCardClass(props.view))}
      {...others}
    >
      <InstanceIcon
        class={cn(getInstanceCardIconClass(props.view), '[&>img]:min-h-0')}
        src={props.instance.iconPath ?? undefined}
      />
      <InstanceTitle
        class={cn('select-none', { contents: isRow() })}
        detailsClass={cn({ 'justify-start gap-2': isRow() })}
        name={props.instance.name}
        loader={loaderName()}
        gameVersion={props.instance.gameVersion}
      />
      <Show when={isRow()}>
        <InstanceRowPlay
          lastPlayed={props.instance.lastPlayed}
          timePlayed={props.instance.timePlayed}
        />
      </Show>
      <Switch>
        <Match when={props.isLoading}>
          <div
            class={cn(markClass(), 'animate-pulse bg-warning fade-in-0')}
            data-state-mark='loading'
          />
        </Match>
        <Match when={props.isRunning}>
          <div
            class={cn(markClass(), 'bg-success')}
            data-state-mark='running'
          />
        </Match>
      </Switch>
    </Polymorphic>
  );
};
