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

import { unlockedPicks } from '@/features/content';
import {
  LeaveRemoved,
  useInstance,
  wasInstanceRemoved,
} from '@/features/instance';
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

  // The instance of the address, once the catalog has had it on screen. A visit to another
  // catalog forgets it: the layout stays mounted between them.
  const shownId = createMemo<string | undefined>(
    (previous) =>
      instance.data()?.id ??
      (previous === params().instanceId ? previous : undefined),
  );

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
        ...(instanceId && unlockedPicks(filters)),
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
        class='
          gap-2 [@media(min-height:600px)]:gap-4 px-page flex size-full flex-col
          overflow-hidden
        '
        {...others}
      >
        <Show when={isInstancePage()}>
          <>
            <Switch
              fallback={<ContentPageInstanceInfo instance={instance.data()} />}
            >
              {/* Removed while on screen; an address that never led to one keeps saying so. */}
              <Match
                when={
                  instance.isNotFound() && shownId() === params().instanceId
                }
              >
                <LeaveRemoved toHome />
              </Match>
              {/* Back or Forward to the catalog of one deleted since. */}
              <Match
                when={
                  instance.isNotFound() &&
                  wasInstanceRemoved(params().instanceId)
                }
              >
                <LeaveRemoved toHome={false} />
              </Match>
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
