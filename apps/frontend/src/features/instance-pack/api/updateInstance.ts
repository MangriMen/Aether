import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { isCancelledError, showError } from '@/features/errors';
import { instanceKeys, useInstanceName } from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { showPackFilesLeft } from '../ui/showPackFiles';
import {
  closePackGameWaiting,
  forgetPackGameWaiting,
} from '../ui/showPackGameWaiting';
import { closePackUpdateFailed } from '../ui/showPackUpdateFailed';

export const useUpdateInstance = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();

  const queryClient = useQueryClient();

  return useMutation(() => ({
    // Without a version, the update picks one itself.
    mutationFn: ({ id, version }: { id: string; version?: string }) =>
      instanceCommands.update(id, version ?? null, null),
    // Wherever it was started from, a second one is not to be offered meanwhile, and how the
    // last one failed is out of date.
    onMutate: ({ id }) => {
      closePackGameWaiting(id);
      closePackUpdateFailed(id);
    },
    onSuccess: (filesToChoose, { id }) => {
      forgetPackGameWaiting(id);

      if (filesToChoose === 0) {
        return;
      }

      void nameOf(id).then((instanceName) => {
        showPackFilesLeft({
          instanceId: id,
          instanceName,
          count: filesToChoose,
          t,
        });
      });
    },
    onSettled: (_data, _err, { id }) => {
      // An update can leave the recorded version as it was, and so the key of the check.
      void queryClient.invalidateQueries({
        queryKey: instanceKeys.packUpdates(id),
      });
      void queryClient.invalidateQueries({
        queryKey: instanceKeys.packFiles(id),
      });
    },
    onError: (err, { id }) => {
      if (isCancelledError(err)) {
        return;
      }

      void nameOf(id).then((name) => {
        showError({
          title: t('instance.updateError', { name }),
          err,
          t,
        });
      });
    },
  }));
};
