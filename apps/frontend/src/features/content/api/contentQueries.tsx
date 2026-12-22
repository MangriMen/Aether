import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/solid-query';
import { mapArray, type Accessor } from 'solid-js';

import type { Instance } from '@/features/instance';
import type {
  ContentInstallParamsDto,
  ContentSearchParamsDto,
} from '@/platform/bindings/instance';
import type { PartialBy } from '@/shared/utils';

import {
  isCancelledError,
  isLauncherError,
  showError,
} from '@/features/errors';
import { invalidateInstanceContent } from '@/features/instance';
import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery } from '@/shared/query';
import { Button, showToast } from '@/shared/ui-kit';

import type { ContentCompatibilityCheckParams } from '../model/compatibility';
import type {
  ContentGetParams,
  ContentGetVersionParams,
  ContentListVersionParams,
} from '../model/contentItem';

import {
  contentSearchResultDtoToContentSearchResult,
  contentVersionDtoToContentVersion,
} from '../model/contentItemMappers';
import { ContentType } from '../model/contentType';
import { CONTENT_QUERY_KEYS } from './contentQueryKeys';
import { listContentBatched } from './listContentBatched';

export const useContentProviders = () => {
  return useAnsweredQuery(() => ({
    queryKey: CONTENT_QUERY_KEYS.PROVIDERS(),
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
      queryKey: params_
        ? CONTENT_QUERY_KEYS.SEARCH(params_)
        : CONTENT_QUERY_KEYS.SEARCH_EMPTY(),
      queryFn: () => instanceCommands.searchContent(params_!),
      enabled: Boolean(params_),
      select: contentSearchResultDtoToContentSearchResult,
    };
  });
};

const instanceContentsQuery = (id: string | undefined) => ({
  queryKey: CONTENT_QUERY_KEYS.BY_INSTANCE(id ?? ''),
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

export const useDisableContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, paths }: { id: string; paths: string[] }) =>
      instanceCommands.disableContents(id, paths),
    // A toggle that failed on some files changed the others.
    onSettled: (_, __, { id }) => {
      invalidateInstanceContent(queryClient, id);
    },
    onError: (err) => {
      showError({
        title: t('content.failedToDisable'),
        err,
        t,
      });
    },
  }));
};

export const useEnableContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, paths }: { id: string; paths: string[] }) =>
      instanceCommands.enableContents(id, paths),
    // A toggle that failed on some files changed the others.
    onSettled: (_, __, { id }) => {
      invalidateInstanceContent(queryClient, id);
    },
    onError: (err) => {
      showError({
        title: t('content.failedToEnable'),
        err,
        t,
      });
    },
  }));
};

export const useRemoveContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, paths }: { id: string; paths: string[] }) =>
      instanceCommands.removeContents(id, paths),
    onSuccess: (_, { id }) => {
      invalidateInstanceContent(queryClient, id);
    },
    onError: (err) => {
      showError({
        title: t('content.failedToRemove'),
        err,
        t,
      });
    },
  }));
};

const isProviderNotChosen = (err: unknown) =>
  isLauncherError(err) &&
  err.type === 'instance' &&
  err.payload.code === 'PLATFORM_PROVIDER_NOT_CHOSEN';

/** What is being installed now, from whichever page started it. */
export const usePendingContentInstalls = () =>
  useMutationState(() => ({
    filters: { mutationKey: CONTENT_QUERY_KEYS.INSTALL(), status: 'pending' },
    select: (mutation) => mutation.state.variables as ContentInstallParamsDto,
  }));

export const useInstallContent = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const settingsParams = useSettingsSearchParams();

  return useMutation(() => ({
    mutationKey: CONTENT_QUERY_KEYS.INSTALL(),
    mutationFn: (payload: ContentInstallParamsDto) =>
      instanceCommands.installContent(payload),
    onSuccess: (_, payload) => {
      if (payload.type === 'atomic') {
        invalidateInstanceContent(queryClient, payload.data.instanceId);
      }

      const contentType =
        payload.type === 'atomic'
          ? payload.data.contentType
          : ContentType.Modpack;

      showToast({
        title: t('content.installed', {
          contentType: t(`content.${contentType}`) || '',
        }),
        variant: 'success',
      });
    },
    onError: (err) => {
      if (!isCancelledError(err)) {
        // Not called off by the user: report it.
        showError({
          title: t('content.failedToInstall'),
          err,
          t,
          action: isProviderNotChosen(err) ? (
            <Button
              size='sm'
              onClick={() => settingsParams.open(SettingsTab.ContentProviders)}
            >
              {t('settings.contentProviders.choose')}
            </Button>
          ) : undefined,
        });
      }
    },
  }));
};

export const useImportContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({
      id,
      paths,
      type,
    }: {
      id: string;
      paths: string[];
      type: ContentType;
    }) => instanceCommands.importContents(id, type, paths),
    onSuccess: (_, { id, type }) => {
      invalidateInstanceContent(queryClient, id);

      showToast({
        title: t('content.imported', {
          contentType: t(`content.${type}`) || '',
        }),
        variant: 'success',
      });
    },
    onError: (err) => {
      showError({
        title: t('content.failedToImport'),
        err,
        t,
      });
    },
  }));
};

const CHECK_COMPATIBILITY_QUERY = (
  ids: Instance['id'][],
  {
    providerId,
    contentItem,
  }: PartialBy<ContentCompatibilityCheckParams, 'providerId'>,
) => {
  const params_ = providerId && { providerId, contentItem };

  return {
    queryKey: params_
      ? CONTENT_QUERY_KEYS.COMPATIBILITY(ids, params_)
      : CONTENT_QUERY_KEYS.COMPATIBILITY_EMPTY(),
    queryFn: () => instanceCommands.checkCompatibility(ids, params_!),
    enabled: Boolean(params_) && ids.length > 0,
  };
};

/** Warms the cache of the compatibility check; a failure is left to the check itself. */
export const usePrefetchCompatibility = () => {
  const queryClient = useQueryClient();

  return async (
    ids: Instance['id'][],
    params: PartialBy<ContentCompatibilityCheckParams, 'providerId'>,
  ) => {
    const query = CHECK_COMPATIBILITY_QUERY(ids, params);

    // `prefetchQuery` does not look at `enabled`.
    if (query.enabled) {
      await queryClient.prefetchQuery(query);
    }
  };
};

export const useCheckCompatibility = (
  instanceIds: Accessor<Instance['id'][]>,
  checkParams: Accessor<
    PartialBy<ContentCompatibilityCheckParams, 'providerId'>
  >,
) =>
  useAnsweredQuery(() =>
    CHECK_COMPATIBILITY_QUERY(instanceIds(), checkParams()),
  );

export const useContent = (params: Accessor<ContentGetParams | undefined>) => {
  return useAnsweredQuery(() => {
    const params_ = params();

    return {
      queryKey: params_
        ? CONTENT_QUERY_KEYS.GET(params_)
        : CONTENT_QUERY_KEYS.GET_EMPTY(),
      queryFn: () => instanceCommands.getContent(params_!),
      enabled: Boolean(params_),
    };
  });
};

export const useContentVersion = (
  params: Accessor<ContentGetVersionParams | undefined>,
) => {
  return useAnsweredQuery(() => {
    const params_ = params();

    return {
      queryKey: params_
        ? CONTENT_QUERY_KEYS.GET_VERSION(params_)
        : CONTENT_QUERY_KEYS.GET_VERSION_EMPTY(),
      queryFn: () => instanceCommands.getContentVersion(params_!),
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
        ? CONTENT_QUERY_KEYS.LIST_CONTENT_VERSION(params_)
        : CONTENT_QUERY_KEYS.LIST_CONTENT_VERSION_EMPTY(),
      queryFn: () => instanceCommands.listContentVersion(params_!),
      enabled: Boolean(params_),
      select: (data) => data.map(contentVersionDtoToContentVersion),
    };
  });
};
