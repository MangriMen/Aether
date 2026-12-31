import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { type RouteSectionProps } from '@solidjs/router';
import { createMemo, Match, Show, Switch, omit } from 'solid-js';

import {
  useBrokenInstances,
  useInstance,
  useInstanceDir,
  wasInstanceRemoved,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { LoadError, Skeleton } from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

import { Body } from './Body';
import { BrokenInstanceView } from './BrokenInstanceView';
import { Header } from './Header';
import { LeaveRemoved } from './LeaveRemoved';
import { NotInstalledNotice } from './NotInstalledNotice';

export type InstancePageProps = ComponentProps<'div'> & RouteSectionProps;

export const InstancePage: Component<InstancePageProps> = (props) => {
  const others = omit(props, 'params', 'location', 'data', 'children');

  const id = createMemo(
    () =>
      // router 2 hands out decoded params
      props.params.id || undefined,
  );

  const [{ t }] = useTranslation();

  const instance = useInstance(() => id());
  const instancePath = useInstanceDir(() => id());
  const brokenInstances = useBrokenInstances();
  const broken = createMemo(() =>
    brokenInstances.data()?.find((entry) => entry.id === id()),
  );
  const isLoading = () => instance.isLoading() || brokenInstances.isLoading();
  const showSkeleton = createDelayedFlag(isLoading);

  // A damaged instance is only told apart by the broken list, so that is asked again too.
  const retry = () => {
    instance.refetch();

    if (brokenInstances.isFailed()) {
      brokenInstances.refetch();
    }
  };

  // The last instance the page has had on screen, a damaged one included.
  const shownId = createMemo<string | undefined>(
    (previous) => instance.data()?.id ?? broken()?.id ?? previous,
  );

  return (
    <div
      // With the instance, or a damaged one, what is at the bottom keeps the room itself.
      class={cn(
        'gap-3 [@media(min-height:600px)]:gap-4 px-page flex size-full flex-col',
        {
          'pb-page': !instance.data() && !broken(),
        },
      )}
      {...others}
    >
      <Show
        when={instance.data()}
        fallback={
          <Switch>
            {/* Ahead of the failures: its own request answers such an instance with an error. */}
            <Match when={broken()}>
              {(entry) => <BrokenInstanceView instance={entry()} />}
            </Match>
            <Match when={isLoading()}>
              <Show when={showSkeleton()}>
                <Skeleton class='w-full' height={84} radius={8} />
                <Skeleton class='grow' radius={8} />
              </Show>
            </Match>
            {/* Removed while on screen; an address that never led to one keeps saying so. */}
            <Match when={instance.isNotFound() && shownId() === id()}>
              <LeaveRemoved toHome />
            </Match>
            {/* Back or Forward to the page of one deleted since. */}
            <Match when={instance.isNotFound() && wasInstanceRemoved(id())}>
              <LeaveRemoved toHome={false} />
            </Match>
            <Match when={instance.isNotFound()}>
              <h2
                class='
                  text-xl font-semibold flex size-full flex-col items-center
                  justify-center
                '
              >
                {t('instance.notFound', { id: id() ?? '???' })}
              </h2>
            </Match>
            <Match when={instance.isFailed()}>
              <LoadError class='m-auto' onRetry={retry} />
            </Match>
          </Switch>
        }
      >
        {(instance) => (
          <>
            <Header instance={instance()} />
            <Show when={instance().installStage === 'not_installed'}>
              <NotInstalledNotice instance={instance()} />
            </Show>
            <Body instance={instance()} instancePath={instancePath.data()} />
          </>
        )}
      </Show>
      {props.children}
    </div>
  );
};
