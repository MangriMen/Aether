import {
  useMutation,
  useMutationState,
  useQueryClient,
  type QueryClient,
} from '@tanstack/solid-query';
import { onFlush } from 'solid-js';

import type { Instance, NewInstance } from '@/features/instance';
import type {
  ContentInstallParamsDto,
  ContentTypeDto,
} from '@/platform/bindings/instance';

import {
  getTranslatedError,
  isCancelledError,
  isLauncherError,
  type LauncherError,
  showError,
} from '@/features/errors';
import { instanceCache, useInstanceName } from '@/features/instance';
import { offerTaskRetry, withdrawTaskRetry } from '@/features/progress';
import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation, type TFunction } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';
import { noop } from '@/shared/utils';

import type { ContentItem, ProviderId } from '../model/contentItem';

import { ContentType } from '../model/contentType';
import { getInstallLoader } from '../model/getInstallLoader';
import { getInstallPayload } from '../model/getInstallPayload';
import {
  bringsDependencies,
  previewsDependencies,
} from '../model/installPreview';
import { showContentNotInstalled } from '../ui/showContentNotInstalled';
import { showInstallFailed } from '../ui/showInstallFailed';
import { contentKeys } from './contentQueryKeys';
import { useFetchInstallPreview } from './installPreviewQueries';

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

const isInstanceError = (err: unknown, code: string): err is LauncherError =>
  isLauncherError(err) && err.type === 'instance' && err.payload.code === code;

/** Nothing failed where the install asked for is already running: says so. */
const reportedAsRunning = (err: unknown, t: TFunction): boolean => {
  if (!isInstanceError(err, 'CONTENT_ALREADY_INSTALLING')) {
    return false;
  }

  showToast({ title: getTranslatedError(err, t) });

  return true;
};

interface ContentInstall {
  payload: ContentInstallParamsDto;
  /** Of the project, for the messages: the payload has its id only. */
  name: string;
  /** Run again after a failure: the instance is asked anew what it runs. */
  isRetry?: boolean;
}

/** A content install into an instance that is made for it first. */
export interface NewInstanceInstall {
  instance: NewInstance;
  item: Pick<ContentItem, 'id' | 'name' | 'contentType'>;
  providerId: ProviderId;
  /** The version the user named; the provider picks one without it. */
  contentVersion?: string;
  /** Set once the instance exists: a retry installs into it and creates nothing. */
  createdId?: string;
  /** What was asked of the backend last, set with it. */
  payload?: ContentInstallParamsDto;
  /** The content alone, without what it needs. */
  skipDependencies?: boolean;
  /** The instances there were before this one, set as the mutation starts. */
  earlierIds?: string[];
}

export interface PendingContentInstall {
  contentId: string;
  /** `null` where no instance can be named: the content is installing everywhere. */
  instanceId: string | null;
  /** The instance is still being made: it is none of these. */
  notInstanceIds?: string[];
}

/** What is being installed now, from whichever page started it. */
export const usePendingContentInstalls = () => {
  const installs = useMutationState(() => ({
    filters: { mutationKey: contentKeys.install(), status: 'pending' },
    select: (mutation): PendingContentInstall => {
      const { type, data } = (mutation.state.variables as ContentInstall)
        .payload;

      return {
        contentId: data.contentId,
        instanceId: type === 'modpack' ? null : data.instanceId,
      };
    },
  }));

  // The backend hears of these only once the instance is made, which takes the game install.
  const forNewInstances = useMutationState(() => ({
    filters: { mutationKey: contentKeys.createAndInstall(), status: 'pending' },
    select: (mutation): PendingContentInstall => {
      const { item, createdId, earlierIds } = mutation.state
        .variables as NewInstanceInstall;

      return createdId
        ? { contentId: item.id, instanceId: createdId }
        : { contentId: item.id, instanceId: null, notInstanceIds: earlierIds };
    },
  }));

  return () => [...installs(), ...forNewInstances()];
};

const installAndRefresh = async (
  queryClient: QueryClient,
  payload: ContentInstallParamsDto,
) => {
  const installedAs = await instanceCommands.installContent(payload);

  if (payload.type === 'atomic') {
    // What is there has changed, so what would come along has too.
    void queryClient.invalidateQueries({
      queryKey: contentKeys.previews(payload.data.instanceId),
    });
    await instanceCache.invalidate.content(
      queryClient,
      payload.data.instanceId,
    );
  }

  return installedAs;
};

/** The payload for the version and loader the instance runs now, not at the first attempt. */
const forInstanceNow = async (
  payload: ContentInstallParamsDto,
): Promise<ContentInstallParamsDto> => {
  if (payload.type !== 'atomic') {
    return payload;
  }

  const { instanceId, contentType, loader } = payload.data;
  const instance = await instanceCommands.get(instanceId);

  return {
    type: 'atomic',
    data: {
      ...payload.data,
      gameVersion: instance.gameVersion,
      loader: getInstallLoader(
        contentType,
        instance.loader,
        loader ?? undefined,
      ),
    },
  };
};

/**
 * After a failed install: whether trying without what the content needs makes sense. The failure
 * does not name the file, so any content that brings something gets the way round.
 */
const useCanInstallAlone = () => {
  const fetchPreview = useFetchInstallPreview();

  return async (payload: ContentInstallParamsDto, err: unknown) => {
    if (
      payload.type !== 'atomic' ||
      payload.data.skipDependencies ||
      !previewsDependencies(payload.data.contentType) ||
      isInstanceError(err, 'PLATFORM_PROVIDER_NOT_CHOSEN') ||
      isInstanceError(err, 'NOT_FOUND')
    ) {
      return false;
    }

    const preview = await fetchPreview(payload);

    return Boolean(preview && bringsDependencies(preview));
  };
};

const withoutDependencies = (
  payload: ContentInstallParamsDto,
): ContentInstallParamsDto =>
  payload.type === 'atomic'
    ? { type: 'atomic', data: { ...payload.data, skipDependencies: true } }
    : payload;

const useShowContentInstalled = () => {
  const [{ t }] = useTranslation();
  const instanceName = useInstanceName();

  return (
    installedAs: ContentTypeDto | null,
    { payload, name }: ContentInstall,
  ) => {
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
  };
};

const getNewInstancePayload = (
  {
    item,
    providerId,
    contentVersion,
    createdId,
    skipDependencies,
  }: NewInstanceInstall,
  target: Pick<Instance, 'gameVersion' | 'loader'>,
) => {
  const payload = getInstallPayload({
    item,
    contentVersion,
    providerId,
    instanceId: createdId,
    instance: target,
    filters: undefined,
  });

  if (!payload) {
    throw new Error('Content install data is missing');
  }

  return skipDependencies ? withoutDependencies(payload) : payload;
};

/**
 * Creates an instance and installs content into it, one thing to the user. A failed creation
 * leaves nothing to install into; a failed install leaves the instance, and can be tried again.
 */
export const useCreateAndInstallContent = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const settingsParams = useSettingsSearchParams();
  const showContentInstalled = useShowContentInstalled();
  const canInstallAlone = useCanInstallAlone();

  const mutation = useMutation(() => ({
    mutationKey: contentKeys.createAndInstall(),
    mutationFn: async (request: NewInstanceInstall) => {
      let target: Pick<Instance, 'gameVersion' | 'loader'>;

      if (request.createdId) {
        // A retry: the instance may have been changed or removed since.
        target = await instanceCommands.get(request.createdId);
      } else {
        const { gameVersion, modLoader } = request.instance;

        // The create command answers only once the game is installed. The list of instances
        // may not have the new one yet, so the form says what it runs.
        request.createdId = await instanceCommands.create(request.instance);
        target = { gameVersion, loader: modLoader };
      }

      const payload = getNewInstancePayload(request, target);
      request.payload = payload;
      const installedAs = await installAndRefresh(queryClient, payload);

      return { installedAs, payload };
    },
    onMutate: (request) => {
      const { createdId, instance, item } = request;

      if (createdId) {
        onFlush(() =>
          withdrawTaskRetry({ instanceId: createdId, contentId: item.id }),
        );
      } else {
        // The new one is listed while its game installs, before its id is answered.
        request.earlierIds = instanceCache.getData.ids(queryClient);

        // A mutation holds its writes until it ends, the toast among them.
        onFlush(() => {
          showToast({
            title: t('content.target.creating', { instance: instance.name }),
            description: t('content.target.installNext', { name: item.name }),
          });
        });
      }
    },
    onSuccess: ({ installedAs, payload }, request) => {
      showContentInstalled(installedAs, { payload, name: request.item.name });
    },
    onError: (err, request) => {
      // Called off by the user: nothing to report, and nothing more to install.
      if (isCancelledError(err)) {
        return;
      }

      if (!request.createdId) {
        showError({ title: t('instance.createError'), err, t });
        return;
      }

      if (reportedAsRunning(err, t)) {
        return;
      }

      // Removed since: there is nothing to try again into.
      if (isInstanceError(err, 'NOT_FOUND')) {
        showError({
          title: t('content.failedToInstall', { name: request.item.name }),
          err,
          t,
        });
        return;
      }

      // A failure is reported by this same handler.
      const retry = () => void mutation.mutate({ ...request }).catch(noop);

      offerTaskRetry(
        { instanceId: request.createdId, contentId: request.item.id },
        retry,
      );
      const report = (canSkip: boolean) =>
        showContentNotInstalled({
          title: t('content.target.notInstalled', {
            instance: request.instance.name,
            name: request.item.name,
          }),
          err,
          t,
          onRetry: retry,
          onChooseProvider: isInstanceError(err, 'PLATFORM_PROVIDER_NOT_CHOSEN')
            ? () => settingsParams.open(SettingsTab.ContentProviders)
            : undefined,
          onInstallAlone: canSkip
            ? () =>
                void mutation
                  .mutate({ ...request, skipDependencies: true })
                  .catch(noop)
            : undefined,
        });

      if (request.payload) {
        void canInstallAlone(request.payload, err).then(report);
        return;
      }

      report(false);
    },
  }));

  return mutation;
};

export const useInstallContent = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const settingsParams = useSettingsSearchParams();
  const instanceName = useInstanceName();
  const showContentInstalled = useShowContentInstalled();
  const canInstallAlone = useCanInstallAlone();

  const mutation = useMutation(() => ({
    mutationKey: contentKeys.install(),
    // The contents are read again inside the mutation: `usePendingContentInstalls` reads the
    // cache, where it is over as soon as this resolves, before `onSuccess` runs.
    mutationFn: async ({ payload, isRetry }: ContentInstall) =>
      installAndRefresh(
        queryClient,
        isRetry ? await forInstanceNow(payload) : payload,
      ),
    onMutate: ({ payload }) => {
      if (payload.type === 'atomic') {
        // A mutation holds its writes until it ends.
        onFlush(() => withdrawTaskRetry(payload.data));
      }
    },
    onSuccess: showContentInstalled,
    onError: (err, { payload, name }) => {
      // Called off by the user: nothing to report.
      if (isCancelledError(err)) {
        return;
      }

      if (reportedAsRunning(err, t)) {
        return;
      }

      // A modpack makes its own instance: there is nothing to run again into.
      if (payload.type === 'atomic' && !isInstanceError(err, 'NOT_FOUND')) {
        offerTaskRetry(
          payload.data,
          () =>
            void mutation.mutate({ payload, name, isRetry: true }).catch(noop),
        );
      }

      const showFailed = (title: string | undefined, canSkip = false) =>
        showInstallFailed({
          title,
          err,
          t,
          onChooseProvider: isInstanceError(err, 'PLATFORM_PROVIDER_NOT_CHOSEN')
            ? () => settingsParams.open(SettingsTab.ContentProviders)
            : undefined,
          onInstallAlone: canSkip
            ? () =>
                void mutation
                  .mutate({
                    payload: withoutDependencies(payload),
                    name,
                    isRetry: true,
                  })
                  .catch(noop)
            : undefined,
        });

      if (payload.type === 'modpack') {
        showFailed(t('content.failedToInstall', { name }));
        return;
      }

      void Promise.all([
        instanceName(payload.data.instanceId),
        canInstallAlone(payload, err),
      ]).then(([instance, canSkip]) =>
        showFailed(
          t('content.failedToInstallIntoInstance', { name, instance }),
          canSkip,
        ),
      );
    },
  }));

  return mutation;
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
