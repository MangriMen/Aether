import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { For, Match, Show, Switch, omit } from 'solid-js';

import { useBrokenInstances, useInstances } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { LoadError, SkeletonList, useArrowNavigation } from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

import { BrokenInstanceCard } from './BrokenInstanceCard';
import { InstanceControlledCard } from './InstanceControlledCard';

export type InstancesPanelProps = ComponentProps<'div'>;

export const InstancesPanel: Component<InstancesPanelProps> = (props) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();

  const instances = useInstances();
  const brokenInstances = useBrokenInstances();

  const { setRef, onKeyDown } = useArrowNavigation();

  // A cached or quick load would only flash the skeletons.
  const showSkeleton = createDelayedFlag(instances.isLoading);

  return (
    <div
      role='presentation'
      ref={setRef}
      onKeyDown={onKeyDown}
      class={cn('gap-4 flex flex-wrap', props.class)}
      {...others}
    >
      <Switch>
        <Match when={instances.isLoading()}>
          <Show when={showSkeleton()}>
            <SkeletonList itemsCount={4} width={132} height={132} radius={6} />
          </Show>
        </Match>
        <Match when={instances.isFailed()}>
          <LoadError class='m-auto' onRetry={instances.refetch} />
        </Match>
        {/* Only once both lists have answered: a failed one, or its retry, is not an empty one. */}
        <Match
          when={
            instances.data()?.length === 0 &&
            brokenInstances.data()?.length === 0
          }
        >
          <p class='text-muted-foreground m-auto text-center whitespace-pre-line'>
            {t('home.noInstances')}
          </p>
        </Match>
        <Match when={instances.data()}>
          <For each={instances.data()}>
            {(instance) => <InstanceControlledCard instance={instance} />}
          </For>
        </Match>
      </Switch>
      {/* Shown whichever way the list of the readable ones went, so an instance that cannot
          be read is not missing just because another one failed to load. */}
      <For each={brokenInstances.data()}>
        {(instance) => <BrokenInstanceCard instance={instance} />}
      </For>
      <Show when={brokenInstances.isFailed()}>
        <LoadError
          class='w-full self-start'
          variant='inline'
          message={t('instance.broken.listError')}
          onRetry={brokenInstances.refetch}
        />
      </Show>
    </div>
  );
};
