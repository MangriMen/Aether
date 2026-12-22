import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { type RouteSectionProps } from '@solidjs/router';
import { createMemo, Match, Switch, omit } from 'solid-js';

import { useInstance, useInstanceDir } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { DelayedShow, LoadError, Separator, Skeleton } from '@/shared/ui-kit';

import { Body } from './Body';
import { Header } from './Header';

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

  return (
    <div class='gap-4 p-page flex size-full flex-col' {...others}>
      <DelayedShow
        when={instance.data()}
        fallback={
          <Switch>
            <Match when={instance.isLoading()}>
              <Skeleton class='w-full' height={96} radius={8} />
              <Skeleton class='grow' radius={8} />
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
            <Body instance={instance()} instancePath={instancePath.data()} />
          </>
        )}
      </DelayedShow>
      {props.children}
    </div>
  );
};
