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

export const useChoosePackFiles = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, copies }: { id: Instance['id']; copies: PackCopy[] }) =>
      instanceCommands.choosePackFiles(id, copies),
    // Of several files some may be exchanged before one fails.
    onSettled: (_data, _err, { id }) => {
      void instanceCache.invalidate.content(queryClient, id);

      // Awaited: the choice is under way until the list tells its outcome.
      return queryClient.invalidateQueries({
        queryKey: instanceKeys.packFiles(id),
      });
    },
    onError: (err) => {
      showError({ title: t('instance.packFiles.chooseError'), err, t });
    },
  }));
};
