import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { instanceCache } from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import type { ContentType } from '../model/contentType';

import { useFileHeldByGame } from '../lib/useFileHeldByGame';
import { contentKeys } from './contentQueryKeys';

const refreshAfterToggle = (queryClient: QueryClient, id: string) => {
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
      refreshAfterToggle(queryClient, id);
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
      refreshAfterToggle(queryClient, id);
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

export const useRemoveContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const fileHeldByGame = useFileHeldByGame();

  return useMutation(() => ({
    mutationFn: ({ id, paths }: { id: string; paths: string[] }) =>
      instanceCommands.removeContents(id, paths),
    onSuccess: (_, { id }) => {
      void instanceCache.invalidate.content(queryClient, id);
    },
    onError: (err, { id }) => {
      showError({
        title: t('content.failedToRemove'),
        err,
        t,
        description: fileHeldByGame(err, id),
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
