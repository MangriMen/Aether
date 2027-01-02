import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Polymorphic } from '@kobalte/core/polymorphic';
import { Match, merge, Show, Switch, omit } from 'solid-js';

import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { type Instance } from '../model/instance';
import {
  getInstanceCardClass,
  getInstanceCardIconClass,
  INSTANCE_CARD_SELECTED_CLASS,
  type InstanceCardView,
} from '../model/instanceCardClass';
import { getInstanceIconProps } from '../model/instanceIconProps';
import { InstanceIcon } from './InstanceIcon';
import { InstanceNotInstalledBadge } from './InstanceNotInstalledBadge';
import { InstanceRowActivity } from './InstanceRowActivity';
import { InstanceTitle } from './InstanceTitle';

export type InstanceCardProps = {
  instance: Instance;
  view?: InstanceCardView;
  isLoading?: boolean;
  isRunning?: boolean;
  isSelected?: boolean;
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
    'isSelected',
    'class',
  );

  const [{ t }] = useTranslation();

  const isRow = () => props.view === 'rows';
  const isTile = () => props.view === 'tile';
  // A tile has no room over its picture: the line under the name says it.
  const isSaidUnderName = () =>
    isTile() && props.instance.installStage === 'not_installed';

  // In a row and in a tile the play button has the right edge, so the mark moves to the picture.
  const markClass = () =>
    cn('size-2.5 absolute rounded-full', {
      'top-2 right-2': !isRow() && !isTile(),
      'top-1 left-9': isRow(),
      'top-1.5 left-10 min-[900px]:left-12 min-[1500px]:top-2 min-[1500px]:left-15':
        isTile(),
    });

  return (
    <Polymorphic
      class={cn(props.class, getInstanceCardClass(props.view), {
        [INSTANCE_CARD_SELECTED_CLASS]: props.isSelected,
      })}
      {...others}
    >
      <InstanceIcon
        data-flight='picture'
        class={cn(getInstanceCardIconClass(props.view), '[&>img]:min-h-0')}
        {...getInstanceIconProps(props.instance)}
      />
      <InstanceTitle
        class={cn('select-none', { 'min-w-0 flex-1': isTile() })}
        isRow={isRow()}
        isCompact={isTile()}
        name={props.instance.name}
        loader={
          isSaidUnderName()
            ? t('instance.notInstalled')
            : MOD_LOADER_NAMES[props.instance.loader]
        }
        gameVersion={isSaidUnderName() ? undefined : props.instance.gameVersion}
      />
      <Show
        when={isRow()}
        fallback={
          <Show
            when={!isTile() && props.instance.installStage === 'not_installed'}
          >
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
