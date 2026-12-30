import { queryOptions, skipToken, useQueryClient } from '@tanstack/solid-query';
import { createMemo, mapArray, type Accessor } from 'solid-js';

import type { Instance } from '@/features/instance';
import type {
  ContentSearchParamsDto,
  ContentSearchResultDto,
} from '@/platform/bindings/instance';
import type { PartialBy } from '@/shared/utils';

import { pluginsQueries } from '@/features/plugins';
import { instanceCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import type { ContentCompatibilityCheckParams } from '../model/compatibility';

import {
  isBuiltInProvider,
  type ContentGetParams,
  type ContentGetVersionParams,
  type ContentListVersionParams,
  type ContentSearchCapabilitiesParams,
  type ProviderId,
} from '../model/contentItem';
import {
  contentSearchResultDtoToContentSearchResult,
  contentVersionDtoToContentVersion,
} from '../model/contentItemMappers';
import { contentKeys } from './contentQueryKeys';
import { listContentBatched } from './listContentBatched';

export const useContentProviders = () => {
  return useAnsweredQuery(() => ({
    queryKey: contentKeys.providers(),
    queryFn: instanceCommands.listContentProviders,
  }));
};

/** `data` is of the current search only: it is `undefined` while a new one loads. */
export const useSearchContent = (
  params: Accessor<ContentSearchParamsDto | undefined>,
) => {
  return useAnsweredQuery(() => {
    const params_ = params();

    return {
      queryKey: params_ ? contentKeys.search(params_) : contentKeys.idle(),
      queryFn: params_
        ? () => instanceCommands.searchContent(params_)
        : skipToken,
      enabled: Boolean(params_),
      select: contentSearchResultDtoToContentSearchResult,
    };
  });
};

/** What the search of the provider can filter by. The search does not wait for it. */
export const useSearchCapabilities = (
  params: Accessor<ContentSearchCapabilitiesParams | undefined>,
) =>
  useAnsweredQuery(() => {
    const params_ = params();

    // `queryOptions` keeps `skipToken` from widening to `symbol`.
    return queryOptions({
      queryKey: params_
        ? contentKeys.capabilities(params_)
        : contentKeys.idle(),
      queryFn: params_
        ? async () => {
            // Asked after the search of the same moment: a plugin answers one call at a time,
            // and this one must not stand in its way.
            await new Promise((resolve) => setTimeout(resolve));

            return instanceCommands.getSearchCapabilities(params_);
          }
        : skipToken,
      enabled: Boolean(params_),
      // A list with categories missing is asked for again when it is next needed.
      staleTime: (query) =>
        query.state.data?.categoriesUnavailable ? 0 : 5 * 60 * 1000,
    });
  });

const instanceContentsQuery = (id: string | undefined) => ({
  queryKey: contentKeys.byInstance(id ?? ''),
  queryFn: () => instanceCommands.listContent(id ?? ''),
  enabled: !!id,
});

export const useInstanceContents = (id: Accessor<string | undefined>) =>
  useAnsweredQuery(() => instanceContentsQuery(id()), { reconcile: 'id' });

/**
 * The contents of several instances at once, one query each. Queries that start together are
 * answered by one call to the backend. A query belongs to its id, not to a position in `ids`.
 */
export const useInstancesContents = (ids: Accessor<string[]>) =>
  mapArray(ids, (instanceId) => {
    const contents = useAnsweredQuery(() => ({
      ...instanceContentsQuery(instanceId),
      queryFn: () => listContentBatched(instanceId),
    }));

    return { instanceId, data: contents.data };
  });

const compatibilityQuery = (
  ids: Instance['id'][],
  {
    providerId,
    contentItem,
    versionId,
  }: PartialBy<ContentCompatibilityCheckParams, 'providerId'>,
) => {
  const params_ = providerId && { providerId, contentItem, versionId };

  // `queryOptions` keeps `skipToken` from widening to `symbol`.
  return queryOptions({
    queryKey: params_
      ? contentKeys.compatibility(ids, params_)
      : contentKeys.idle(),
    queryFn: params_
      ? () => instanceCommands.checkCompatibility(ids, params_)
      : skipToken,
    enabled: Boolean(params_) && ids.length > 0,
  });
};

/** Warms the cache of the compatibility check; a failure is left to the check itself. */
export const usePrefetchCompatibility = () => {
  const queryClient = useQueryClient();

  return async (
    ids: Instance['id'][],
    params: PartialBy<ContentCompatibilityCheckParams, 'providerId'>,
  ) => {
    const query = compatibilityQuery(ids, params);

    // `prefetchQuery` does not look at `enabled`.
    if (query.enabled) {
      // Always anew: the game version or loader of an instance may have changed since.
      await queryClient.prefetchQuery({ ...query, staleTime: 0 });
    }
  };
};

/** The check as it answers now, for a press of a button: a failure is the caller's. */
export const useFetchCompatibility = () => {
  const queryClient = useQueryClient();

  return (ids: Instance['id'][], params: ContentCompatibilityCheckParams) =>
    queryClient.fetchQuery({
      ...compatibilityQuery(ids, params),
      staleTime: 0,
    });
};

/** Whether the provider can say what fits an instance: without it nothing is called unsuitable. */
export const useChecksCompatibility = (
  providerId: Accessor<ProviderId | undefined>,
) => {
  // An empty id asks for nothing.
  const pluginId = () =>
    isBuiltInProvider(providerId()) ? '' : (providerId()?.pluginId ?? '');

  const plugin = useAnsweredQuery(() => pluginsQueries.detail(pluginId()));

  return () =>
    isBuiltInProvider(providerId()) ||
    Boolean(
      plugin
        .data()
        ?.capabilities?.contentProviders.find(
          ({ id }) => id === providerId()?.capabilityId,
        )?.handlers.checkCompatibility,
    );
};

export const useCheckCompatibility = (
  instanceIds: Accessor<Instance['id'][]>,
  checkParams: Accessor<
    PartialBy<ContentCompatibilityCheckParams, 'providerId'>
  >,
) =>
  useAnsweredQuery(() => ({
    ...compatibilityQuery(instanceIds(), checkParams()),
    // A check that has just failed before the dialog opened is not run again on opening.
    retryOnMount: false,
  }));

export const contentQuery = (params: ContentGetParams | undefined) =>
  // `queryOptions` keeps `skipToken` from widening to `symbol`.
  queryOptions({
    queryKey: params ? contentKeys.get(params) : contentKeys.idle(),
    queryFn: params ? () => instanceCommands.getContent(params) : skipToken,
    enabled: Boolean(params),
  });

export const useContent = (params: Accessor<ContentGetParams | undefined>) =>
  useAnsweredQuery(() => contentQuery(params()));

/** The icon a search of the catalog has answered with for the item, if one has. */
export const useListedContentIcon = (
  params: Accessor<ContentGetParams | undefined>,
) => {
  const queryClient = useQueryClient();

  return createMemo(() => {
    const params_ = params();

    if (!params_) {
      return undefined;
    }

    const searches = queryClient.getQueriesData<ContentSearchResultDto>({
      queryKey: contentKeys.byProvider(params_.providerId),
      predicate: ({ queryKey }) => contentKeys.isSearch(queryKey),
    });

    for (const [, result] of searches) {
      const item = result?.items.find(({ id }) => id === params_.contentId);

      if (item) {
        return item.iconUrl;
      }
    }

    return undefined;
  });
};

export const useContentVersion = (
  params: Accessor<ContentGetVersionParams | undefined>,
) => {
  return useAnsweredQuery(() => {
    const params_ = params();

    return {
      queryKey: params_ ? contentKeys.getVersion(params_) : contentKeys.idle(),
      queryFn: params_
        ? () => instanceCommands.getContentVersion(params_)
        : skipToken,
      enabled: Boolean(params_),
      select: contentVersionDtoToContentVersion,
    };
  });
};

export const useContentVersions = (
  params: Accessor<ContentListVersionParams | undefined>,
) => {
  return useAnsweredQuery(() => {
    const params_ = params();

    return {
      queryKey: params_
        ? contentKeys.listContentVersion(params_)
        : contentKeys.idle(),
      queryFn: params_
        ? () => instanceCommands.listContentVersion(params_)
        : skipToken,
      enabled: Boolean(params_),
      select: (data) => data.map(contentVersionDtoToContentVersion),
    };
  });
};
