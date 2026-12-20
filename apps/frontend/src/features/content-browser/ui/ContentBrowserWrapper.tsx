import type { RouteSectionProps } from '@solidjs/router';
import type { ComponentProps } from '@solidjs/web';

import { createMemo, omit, type Component } from 'solid-js';

import { useContentContext, useContentProviders } from '@/features/content';
import { useInstance } from '@/features/instance';
import { loadedData } from '@/shared/query';

import { contentProvidersToOptions } from '../model/contentProviderMapper';
import { getAvailableContentTypes } from '../model/getAvailableContentTypes';
import { ContentBrowser } from './ContentBrowser';

export const ContentBrowserWrapper: Component<
  ComponentProps<'div'> & RouteSectionProps
> = (props) => {
  // The route's own props are not attributes of the browser's root element.
  const others = omit(props, 'params', 'location', 'data', 'children');

  const contentProviders = useContentProviders();
  // Not read while loading: the providers feed the options of the search query, which
  // solid-query reads untracked when it builds the observer, and a pending read there throws.
  const contentProvidersOptions = createMemo(
    () => contentProvidersToOptions(loadedData(contentProviders)) ?? [],
  );

  const [context] = useContentContext();

  const instance = useInstance(() => context.instanceId);

  const availableContentTypes = createMemo(() =>
    getAvailableContentTypes(
      instance.data?.loader,
      Boolean(context.instanceId),
    ),
  );

  return (
    <ContentBrowser
      providers={contentProvidersOptions()}
      isProvidersLoading={contentProviders.isLoading}
      isProvidersError={contentProviders.isError}
      types={availableContentTypes()}
      {...others}
    />
  );
};
