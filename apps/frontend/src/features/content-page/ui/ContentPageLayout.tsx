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

import type { ContentFilters } from '@/features/content';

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

    const { filters, filtersLock } = mergeContentFilters(
      getFiltersFromInstance(instanceData),
      getFiltersFromSearchParams(paramsData),
    );

    return {
      filters,
      filtersLock,
    };
  });

  const handleFiltersChange = (filters: ContentFilters) => {
    const instanceId = params().instanceId;

    setParams({
      ...filters,
      // The instance gives these two: a copy in the URL would override it once it changes.
      ...(instanceId && { gameVersions: undefined, loaders: undefined }),
      instanceId,
    });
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
              {/* The list may still hold an instance its own request no longer finds. */}
              <Match when={!instance.data() && instance.isNotFound()}>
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
