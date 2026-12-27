import { useMutation, useQueryClient } from '@tanstack/solid-query';
import { type Accessor } from 'solid-js';

import { showError } from '@/features/errors';
import {
  instanceCache,
  instanceKeys,
  type Instance,
} from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery } from '@/shared/query';

import type { PackCopy } from '../model/packFiles';

/** The files of the instance that have a version of the user's and one of the pack. */
export const usePackFiles = (instanceId: Accessor<Instance['id']>) =>
  useAnsweredQuery(() => {
    const id = instanceId();

    return {
      queryKey: instanceKeys.packFiles(id),
      queryFn: () => instanceCommands.listPackFiles(id),
      // The game and the user change the files, and nothing tells of it.
      staleTime: 0,
    };
  });

const useRefreshPackFiles = () => {
  const queryClient = useQueryClient();

  return (id: Instance['id']) => {
    void instanceCache.invalidate.content(queryClient, id);

    // Awaited: a change is under way until the list tells its outcome.
    return queryClient.invalidateQueries({
      queryKey: instanceKeys.packFiles(id),
    });
  };
};

export const useChoosePackFiles = () => {
  const refresh = useRefreshPackFiles();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, copies }: { id: Instance['id']; copies: PackCopy[] }) =>
      instanceCommands.choosePackFiles(id, copies),
    // Of several files some may be exchanged before one fails.
    onSettled: (_data, _err, { id }) => refresh(id),
    onError: (err) => {
      showError({ title: t('instance.packFiles.chooseError'), err, t });
    },
  }));
};

/** Deletes a changed file the pack no longer has; it is kept as a version to choose. */
export const useRemovePackFile = () => {
  const refresh = useRefreshPackFiles();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, path }: { id: Instance['id']; path: string }) =>
      instanceCommands.removePackFile(id, path),
    onSettled: (_data, _err, { id }) => refresh(id),
    onError: (err) => {
      showError({ title: t('instance.packFiles.removeError'), err, t });
    },
  }));
};
