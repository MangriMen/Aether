import type { RouteSectionProps } from '@solidjs/router';
import type { ComponentProps } from '@solidjs/web';

import { createMemo, omit, Show, type Component } from 'solid-js';

import { useContentContext, useContentProviders } from '@/features/content';
import { useInstance } from '@/features/instance';

import { contentProvidersToOptions } from '../model/contentProviderMapper';
import { getAvailableContentTypes } from '../model/getAvailableContentTypes';
import { ContentBrowser } from './ContentBrowser';

export const ContentBrowserWrapper: Component<
  ComponentProps<'div'> & RouteSectionProps
> = (props) => {
  // The route's own props are not attributes of the browser's root element.
  const others = omit(props, 'params', 'location', 'data', 'children');

  const contentProviders = useContentProviders();
  const contentProvidersOptions = createMemo(
    () => contentProvidersToOptions(contentProviders.data()) ?? [],
  );

  const [context] = useContentContext();

  const instance = useInstance(() => context.instanceId);

  const availableContentTypes = createMemo(() =>
    getAvailableContentTypes(
      instance.data()?.loader,
      Boolean(context.instanceId),
    ),
  );

  // The catalog of an instance is nothing without it: the page above says what happened.
  const isInstanceUnavailable = () =>
    Boolean(context.instanceId) &&
    (instance.isNotFound() || instance.isFailed());
  const isInstancePending = () =>
    Boolean(context.instanceId) && !instance.data();

  return (
    <Show when={!isInstanceUnavailable()}>
      <ContentBrowser
        providers={contentProvidersOptions()}
        isLoading={contentProviders.isLoading() || isInstancePending()}
        isProvidersError={contentProviders.isFailed()}
        types={availableContentTypes()}
        {...others}
      />
    </Show>
  );
};
