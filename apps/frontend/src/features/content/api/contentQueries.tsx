import {
  queryOptions,
  skipToken,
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
import { instanceCache, useInstanceName } from '@/features/instance';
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

export const useDisableContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, paths }: { id: string; paths: string[] }) =>
      instanceCommands.disableContents(id, paths),
    // A toggle that failed on some files changed the others.
    onSettled: (_, __, { id }) => {
      void instanceCache.invalidate.content(queryClient, id);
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
      void instanceCache.invalidate.content(queryClient, id);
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
      void instanceCache.invalidate.content(queryClient, id);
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

interface ContentInstall {
  payload: ContentInstallParamsDto;
  /** Of the project, for the messages: the payload has its id only. */
  name: string;
}

/** What is being installed now, from whichever page started it. */
export const usePendingContentInstalls = () =>
  useMutationState(() => ({
    filters: { mutationKey: contentKeys.install(), status: 'pending' },
    select: (mutation) => (mutation.state.variables as ContentInstall).payload,
  }));

export const useInstallContent = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const settingsParams = useSettingsSearchParams();
  const instanceName = useInstanceName();

  return useMutation(() => ({
    mutationKey: contentKeys.install(),
    // The contents are read again inside the mutation: `usePendingContentInstalls` reads the
    // cache, where it is over as soon as this resolves, before `onSuccess` runs.
    mutationFn: async ({ payload }: ContentInstall) => {
      const installedAs = await instanceCommands.installContent(payload);

      if (payload.type === 'atomic') {
        await instanceCache.invalidate.content(
          queryClient,
          payload.data.instanceId,
        );
      }

      return installedAs;
    },
    onSuccess: (installedAs, { payload, name }) => {
      const showInstalled = (description?: string) =>
        showToast({
          title: t('content.installed', { name }),
          description,
          variant: 'success',
        });

      // A modpack makes its own instance, named after it.
      if (payload.type === 'modpack') {
        showInstalled();
        return;
      }

      // The backend says what was installed: a datapack may stand in for a mod.
      const contentType = installedAs ?? payload.data.contentType;

      void instanceName(payload.data.instanceId).then((instance) => {
        const where = t('content.inInstance', { instance });

        showInstalled(
          contentType === ContentType.DataPack
            ? `${where} ${t('content.addDataPackToWorld')}`
            : where,
        );
      });
    },
    onError: (err, { payload, name }) => {
      // Called off by the user: nothing to report.
      if (isCancelledError(err)) {
        return;
      }

      const showFailed = (title: string | undefined) =>
        showError({
          title,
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

      if (payload.type === 'modpack') {
        showFailed(t('content.failedToInstall', { name }));
        return;
      }

      void instanceName(payload.data.instanceId).then((instance) =>
        showFailed(
          t('content.failedToInstallIntoInstance', { name, instance }),
        ),
      );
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
      void instanceCache.invalidate.content(queryClient, id);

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
    const query = CHECK_COMPATIBILITY_QUERY(ids, params);

    // `prefetchQuery` does not look at `enabled`.
    if (query.enabled) {
      // Always anew: the game version or loader of an instance may have changed since.
      await queryClient.prefetchQuery({ ...query, staleTime: 0 });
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
      queryKey: params_ ? contentKeys.get(params_) : contentKeys.idle(),
      queryFn: params_ ? () => instanceCommands.getContent(params_) : skipToken,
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
