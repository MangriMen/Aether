import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/solid-query';

import { isLauncherError, showError } from '@/features/errors';
import { instanceCache, useRunningInstancesContext } from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import type { ContentType } from '../model/contentType';

import { contentKeys } from './contentQueryKeys';

const refreshAfterToggle = (queryClient: QueryClient, id: string) => {
  void instanceCache.invalidate.content(queryClient, id);
  // What would come along with an install depends on what is enabled.
  void queryClient.invalidateQueries({ queryKey: contentKeys.previews(id) });
};

export const useDisableContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, paths }: { id: string; paths: string[] }) =>
      instanceCommands.disableContents(id, paths),
    // A toggle that failed on some files changed the others.
    onSettled: (_, __, { id }) => {
      refreshAfterToggle(queryClient, id);
    },
    onError: (err) => {
      // The list shows what did and did not switch.
      showError({
        title: t('content.failedToDisable'),
        err,
        t,
        persistent: false,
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
      refreshAfterToggle(queryClient, id);
    },
    onError: (err) => {
      showError({
        title: t('content.failedToEnable'),
        err,
        t,
        persistent: false,
      });
    },
  }));
};

/** A file that another process holds cannot be deleted on Windows. */
const isFileBusyError = (err: unknown): boolean =>
  isLauncherError(err) &&
  err.type === 'instance' &&
  err.payload.code === 'STORAGE' &&
  err.payload.payload.cause.type === 'io' &&
  err.payload.payload.cause.kind === 'resource_busy';

export const useRemoveContents = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();
  const [, { get: getRunning }] = useRunningInstancesContext();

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
        // The running game is the likely holder, and closing it is what helps.
        description:
          getRunning(id)?.isRunning && isFileBusyError(err)
            ? t('content.fileHeldByGame')
            : undefined,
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
