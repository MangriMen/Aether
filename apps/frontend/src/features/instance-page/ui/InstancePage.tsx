import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { type RouteSectionProps } from '@solidjs/router';
import { createMemo, Match, Show, Switch, omit } from 'solid-js';

import { useInstance, useInstanceDir } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { LoadError, Separator, Skeleton } from '@/shared/ui-kit';
import { createDelayedFlag } from '@/shared/utils';

import { Body } from './Body';
import { Header } from './Header';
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
  const showSkeleton = createDelayedFlag(instance.isLoading);

  return (
    <div class='gap-4 p-page flex size-full flex-col' {...others}>
      <Show
        when={instance.data()}
        fallback={
          <Switch>
            <Match when={instance.isLoading()}>
              <Show when={showSkeleton()}>
                <Skeleton class='w-full' height={96} radius={8} />
                <Skeleton class='grow' radius={8} />
              </Show>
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
              <LoadError class='m-auto' onRetry={instance.refetch} />
            </Match>
          </Switch>
        }
      >
        {(instance) => (
          <>
            <Header instance={instance()} instancePath={instancePath.data()} />
            <Separator />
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
