import type { ComponentProps } from '@solidjs/web';

import { type RouteSectionProps } from '@solidjs/router';
import { createMemo, Show, type Component, omit } from 'solid-js';

import type { ContentFilters } from '@/features/content';

import { useInstance } from '@/features/instance';
import { Separator } from '@/shared/ui-kit';

import { useContentPageSearchParams } from '../lib/useContentPageSearchParams';
import { resolveFilters } from '../model/resolveFilters';
import { ContentContextProvider } from './ContentContextProvider';
import { ContentPageInstanceInfo } from './ContentPageInstanceInfo';

export type ContentPageProps = ComponentProps<'div'> & RouteSectionProps;

export const ContentPageLayout: Component<ContentPageProps> = (props) => {
  const others = omit(props, 'params', 'location', 'data', 'children');

  const [params, setParams] = useContentPageSearchParams();

  const instance = useInstance(() => params().instanceId);

  const isInstancePage = createMemo(() => Boolean(params().instanceId));

  const filters = createMemo(() => resolveFilters(instance.data(), params()));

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
      filters={filters()}
      onFiltersChange={handleFiltersChange}
    >
      <div
        class='gap-4 p-page flex size-full flex-col overflow-hidden'
        {...others}
      >
        <Show when={isInstancePage()}>
          <>
            <ContentPageInstanceInfo instance={instance.data()} />
            <Separator />
          </>
        </Show>
        {props.children}
      </div>
    </ContentContextProvider>
  );
};
