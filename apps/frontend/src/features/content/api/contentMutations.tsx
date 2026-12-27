import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/solid-query';

import type { ContentInstallParamsDto } from '@/platform/bindings/instance';

import {
  getTranslatedError,
  isCancelledError,
  isLauncherError,
  type LauncherError,
  showError,
} from '@/features/errors';
import { instanceCache, useInstanceName } from '@/features/instance';
import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { Button, showToast } from '@/shared/ui-kit';

import { ContentType } from '../model/contentType';
import { contentKeys } from './contentQueryKeys';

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

const isAlreadyInstalling = (err: unknown): err is LauncherError =>
  isLauncherError(err) &&
  err.type === 'instance' &&
  err.payload.code === 'CONTENT_ALREADY_INSTALLING';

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

      // Nothing failed: the install asked for is running.
      if (isAlreadyInstalling(err)) {
        showToast({ title: getTranslatedError(err, t) });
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
