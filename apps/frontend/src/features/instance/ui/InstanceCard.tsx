import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Polymorphic } from '@kobalte/core/polymorphic';
import { Match, merge, Switch, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { type Instance } from '../model/instance';
import { INSTANCE_CARD_CLASS } from '../model/instanceCardClass';
import { InstanceIcon } from './InstanceIcon';
import { InstanceTitle } from './InstanceTitle';

export type InstanceCardProps = {
  instance: Instance;
  isLoading?: boolean;
  isRunning?: boolean;
  class?: string;
};

export const InstanceCard = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, InstanceCardProps>,
) => {
  const merged = merge({ as: 'button' }, props);

  const others = omit(merged, 'instance', 'isLoading', 'isRunning', 'class');

  return (
    <Polymorphic class={cn(props.class, INSTANCE_CARD_CLASS)} {...others}>
      <div class='flex items-center justify-center'>
        <InstanceIcon
          class='size-28'
          src={props.instance.iconPath ?? undefined}
        />
      </div>
      <InstanceTitle
        class='select-none'
        name={props.instance.name}
        loader={props.instance.loader}
        gameVersion={props.instance.gameVersion}
      />
      <Switch>
        <Match when={props.isLoading}>
          <div
            class='
              top-2 right-2 size-2.5 animate-pulse bg-warning fade-in-0 absolute
              rounded-full
            '
          />
        </Match>
        <Match when={props.isRunning}>
          <div class='top-2 right-2 size-2.5 bg-success absolute rounded-full' />
        </Match>
      </Switch>
    </Polymorphic>
  );
};
