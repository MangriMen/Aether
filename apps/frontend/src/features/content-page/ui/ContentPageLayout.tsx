import type { ComponentProps } from '@solidjs/web';

import { type RouteSectionProps } from '@solidjs/router';
import {
  createMemo,
  Match,
  Show,
  Switch,
  type Component,
  omit,
} from 'solid-js';

import type { ContentFilters, FiltersChangeOptions } from '@/features/content';

import { useInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { LoadError, Separator } from '@/shared/ui-kit';

import { useContentPageSearchParams } from '../lib/useContentPageSearchParams';
import { getFiltersFromInstance } from '../model/getFiltersFromInstance';
import { getFiltersFromSearchParams } from '../model/getFiltersFromSearchParams';
import { mergeContentFilters } from '../model/mergeContentFilters';
import { ContentContextProvider } from './ContentContextProvider';
import { ContentPageInstanceInfo } from './ContentPageInstanceInfo';

export type ContentPageProps = ComponentProps<'div'> & RouteSectionProps;

export const ContentPageLayout: Component<ContentPageProps> = (props) => {
  const others = omit(props, 'params', 'location', 'data', 'children');

  const [params, setParams] = useContentPageSearchParams();
  const [{ t }] = useTranslation();

  const instance = useInstance(() => params().instanceId);

  const isInstancePage = createMemo(() => Boolean(params().instanceId));

  const contentPageState = createMemo(() => {
    const instanceData = instance.data();
    const paramsData = params();

    const fromAddress = getFiltersFromSearchParams(paramsData);

    const { filters, filtersLock } = mergeContentFilters(
      getFiltersFromInstance(instanceData, fromAddress.filters),
      fromAddress,
    );

    return {
      filters,
      filtersLock,
    };
  });

  const handleFiltersChange = (
    filters: ContentFilters,
    options?: FiltersChangeOptions,
  ) => {
    const instanceId = params().instanceId;

    setParams(
      {
        ...filters,
        // A locked filter is given by the instance: a copy in the URL would outlive its change.
        ...(instanceId &&
          !filters.unlockedGameVersion && { gameVersions: undefined }),
        ...(instanceId && !filters.unlockedLoader && { loaders: undefined }),
        instanceId,
      },
      options,
    );
  };

  return (
    <ContentContextProvider
      instanceId={params().instanceId}
      providerId={params().providerId}
      filters={contentPageState().filters}
      filtersLock={contentPageState().filtersLock}
      onFiltersChange={handleFiltersChange}
    >
      <div
        class='gap-4 p-page flex size-full flex-col overflow-hidden'
        {...others}
      >
        <Show when={isInstancePage()}>
          <>
            <Switch
              fallback={<ContentPageInstanceInfo instance={instance.data()} />}
            >
              <Match when={instance.isNotFound()}>
                <p class='text-muted-foreground'>
                  {t('instance.notFound', { id: params().instanceId ?? '' })}
                </p>
              </Match>
              <Match when={instance.isFailed()}>
                <LoadError variant='inline' onRetry={instance.refetch} />
              </Match>
            </Switch>
            <Separator />
          </>
        </Show>
        {props.children}
      </div>
    </ContentContextProvider>
  );
};
