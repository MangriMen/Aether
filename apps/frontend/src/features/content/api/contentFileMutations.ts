import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { instanceCache } from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import type { ProviderId } from '../model/contentItem';
import type { ContentType } from '../model/contentType';

import { useFileHeldByGame } from '../lib/useFileHeldByGame';
import { contentKeys } from './contentQueryKeys';

const refreshContents = (queryClient: QueryClient, id: string) => {
  void instanceCache.invalidate.content(queryClient, id);
  // What would come along with an install depends on what is enabled.
  void queryClient.invalidateQueries({ queryKey: contentKeys.previews(id) });
};

export const useDisableContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const fileHeldByGame = useFileHeldByGame();

  return useMutation(() => ({
    mutationFn: ({ id, paths }: { id: string; paths: string[] }) =>
      instanceCommands.disableContents(id, paths),
    // A toggle that failed on some files changed the others.
    onSettled: (_, __, { id }) => {
      refreshContents(queryClient, id);
    },
    onError: (err, { id, paths }) => {
      // The list shows what did and did not switch.
      showError({
        title: t('content.failedToDisable'),
        err,
        t,
        persistent: false,
        description: fileHeldByGame(err, id, paths.length),
      });
    },
  }));
};

export const useEnableContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const fileHeldByGame = useFileHeldByGame();

  return useMutation(() => ({
    mutationFn: ({ id, paths }: { id: string; paths: string[] }) =>
      instanceCommands.enableContents(id, paths),
    // A toggle that failed on some files changed the others.
    onSettled: (_, __, { id }) => {
      refreshContents(queryClient, id);
    },
    onError: (err, { id, paths }) => {
      showError({
        title: t('content.failedToEnable'),
        err,
        t,
        persistent: false,
        description: fileHeldByGame(err, id, paths.length),
      });
    },
  }));
};

/** The removal stopped before it began: what was to be disabled first did not switch. */
class NotDisabledError extends Error {
  constructor(cause: unknown) {
    super('Failed to disable the dependents', { cause });
  }
}

export const useRemoveContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const fileHeldByGame = useFileHeldByGame();

  return useMutation(() => ({
    mutationFn: async ({
      id,
      paths,
      disable,
    }: {
      id: string;
      paths: string[];
      /** What needs the removed files: disabled first, so no half of this breaks the game. */
      disable?: string[];
    }) => {
      if (disable?.length) {
        try {
          await instanceCommands.disableContents(id, disable);
        } catch (err) {
          throw new NotDisabledError(err);
        }
      }

      return instanceCommands.removeContents(id, paths);
    },
    // A failed removal may have disabled or removed some files.
    onSettled: (_, __, { id }) => {
      refreshContents(queryClient, id);
    },
    onError: (err, { id, disable }) => {
      if (err instanceof NotDisabledError) {
        showError({
          title: t('content.failedToDisableDependents'),
          err: err.cause,
          t,
          description: fileHeldByGame(err.cause, id, disable?.length),
        });
        return;
      }

      showError({
        title: disable?.length
          ? t('content.failedToRemoveAfterDisabling')
          : t('content.failedToRemove'),
        err,
        t,
        description: fileHeldByGame(err, id),
      });
    },
  }));
};

/** No toast: how it went is shown where it was started. */
export const useLinkContentSources = () => {
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: ({
      id,
      providerId,
      paths,
    }: {
      id: string;
      providerId: ProviderId;
      paths: string[];
    }) => instanceCommands.linkContentSources(id, providerId, paths),
    onSettled: (_, __, { id }) => {
      refreshContents(queryClient, id);
    },
  }));
};

export const useUnlinkContentSource = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, path }: { id: string; path: string }) =>
      instanceCommands.unlinkContentSource(id, path),
    onSettled: (_, __, { id }) => {
      refreshContents(queryClient, id);
    },
    onError: (err) => {
      showError({
        title: t('content.failedToUnlinkSource'),
        err,
        t,
        persistent: false,
      });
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
    // Success says nothing: the files appear in the list. A partly failed import added some.
    onSettled: (_, __, { id }) => {
      void instanceCache.invalidate.content(queryClient, id);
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
