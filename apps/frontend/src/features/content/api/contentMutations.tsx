import {
  useMutation,
  useMutationState,
  useQueryClient,
  type QueryClient,
} from '@tanstack/solid-query';
import { onFlush } from 'solid-js';

import type { NewInstance } from '@/features/instance';
import type { ContentInstallParamsDto } from '@/platform/bindings/instance';

import { isCancelledError, showError } from '@/features/errors';
import { instanceCache, useInstanceName } from '@/features/instance';
import { withdrawTaskRetry } from '@/features/progress';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';
import { noop } from '@/shared/utils';

import type { ContentItem, ProviderId } from '../model/contentItem';

import { useContentInstallStore } from '../model/contentInstallStore';
import { ContentType } from '../model/contentType';
import { getInstallLoader } from '../model/getInstallLoader';
import { contentKeys } from './contentQueryKeys';
import {
  useReportInstallFailure,
  type ContentInstall,
} from './useReportInstallFailure';

/** A content install into an instance that is made for it first. */
export interface NewInstanceInstall {
  instance: NewInstance;
  item: Pick<ContentItem, 'id' | 'name' | 'contentType'>;
  providerId: ProviderId;
  /** The version the user named; the provider picks one without it. */
  contentVersion?: string;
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
  const [running] = useContentInstallStore();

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

  // The backend tells of these installs only once the instance is made, which takes the game
  // install.
  const forNewInstances = useMutationState(() => ({
    filters: { mutationKey: contentKeys.createAndInstall(), status: 'pending' },
    select: (mutation): PendingContentInstall => {
      const { item, earlierIds } = mutation.state
        .variables as NewInstanceInstall;

      return {
        contentId: item.id,
        instanceId: null,
        notInstanceIds: earlierIds,
      };
    },
  }));

  // From then on it is told of by the name of the instance.
  const isTold = ({ contentId, notInstanceIds }: PendingContentInstall) =>
    Object.values(running.installs).some(
      (install) =>
        install.contentId === contentId &&
        install.instanceId &&
        !notInstanceIds?.includes(install.instanceId),
    );

  return () => [
    ...installs(),
    ...forNewInstances().filter((install) => !isTold(install)),
  ];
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

const useShowContentInstalled = () => {
  const [{ t }] = useTranslation();
  const instanceName = useInstanceName();

  return (
    name: string,
    /** Nothing for a modpack: it makes its own instance, named after it. */
    installed?: { instanceId: string; contentType: ContentType },
  ) => {
    const showInstalled = (description?: string, persistent?: boolean) =>
      showToast({
        title: t('content.installed', { name }),
        description,
        variant: 'success',
        persistent,
      });

    if (!installed) {
      showInstalled();
      return;
    }

    void instanceName(installed.instanceId).then((instance) => {
      const where = t('content.inInstance', { instance });

      // A data pack does nothing until it is added to a world: the words about it wait.
      const isDataPack = installed.contentType === ContentType.DataPack;

      showInstalled(
        isDataPack ? `${where} ${t('content.addDataPackToWorld')}` : where,
        isDataPack,
      );
    });
  };
};

/**
 * Creates an instance and installs content into it, one thing to the user and to the backend,
 * which sees it through whatever becomes of the page. Only a failed creation fails here: that
 * the content was not installed is told by an event, see `useContentInstallsListener`.
 */
export const useCreateAndInstallContent = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const showContentInstalled = useShowContentInstalled();

  return useMutation(() => ({
    mutationKey: contentKeys.createAndInstall(),
    mutationFn: ({
      instance,
      item,
      providerId,
      contentVersion,
    }: NewInstanceInstall) =>
      instanceCommands.createWithContent(instance, {
        contentId: item.id,
        contentVersion,
        providerId,
        contentType: item.contentType,
        contentName: item.name,
      }),
    onMutate: (request) => {
      const { instance, item } = request;

      // The new one is listed while its game installs, before its id is answered.
      request.earlierIds = instanceCache.getData.ids(queryClient);

      // A mutation holds its writes until it ends, the toast among them.
      onFlush(() => {
        showToast({
          title: t('content.target.creating', { instance: instance.name }),
          description: t('content.target.installNext', { name: item.name }),
        });
      });
    },
    onSuccess: ({ instanceId, contentInstalled, installedAs }, { item }) => {
      if (!contentInstalled) {
        return;
      }

      // What is there has changed, so what would come along has too.
      void queryClient.invalidateQueries({
        queryKey: contentKeys.previews(instanceId),
      });
      showContentInstalled(item.name, {
        instanceId,
        // The backend says what was installed: a datapack may stand in for a mod.
        contentType: installedAs ?? item.contentType,
      });
    },
    onError: (err) => {
      // Called off by the user: nothing to report.
      if (!isCancelledError(err)) {
        showError({ title: t('instance.createError'), err, t });
      }
    },
  }));
};

export const useInstallContent = () => {
  const queryClient = useQueryClient();
  const showContentInstalled = useShowContentInstalled();
  const reportFailure = useReportInstallFailure();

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
    onSuccess: (installedAs, { payload, name }) => {
      showContentInstalled(
        name,
        payload.type === 'atomic'
          ? {
              instanceId: payload.data.instanceId,
              // The backend says what was installed: a datapack may stand in for a mod.
              contentType: installedAs ?? payload.data.contentType,
            }
          : undefined,
      );
    },
    onError: (err, install) => {
      reportFailure(
        err,
        install,
        (again) => void mutation.mutate(again).catch(noop),
      );
    },
  }));

  return mutation;
};
